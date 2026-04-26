import { SyncStatus, SyncType } from "@prisma/client";
import { db } from "@/lib/db";
import { ReceiptsApiError } from "@/lib/receipts/auth";
import {
  getDropboxAccessToken,
  getDropboxProviderConfig,
  getGoogleSheetsAccessToken,
  isDropboxProviderConfigured,
  isGoogleSheetsProviderConfigured,
} from "@/lib/receipts/providers";
import type { HydratedReceipt } from "@/lib/receipts/receipts";
import {
  appendLedgerRow,
  mirrorReceiptIntoDropbox,
  readStoredReceipt,
} from "@/lib/receipts/storage";

function normalizeDropboxFolderPath(folderPath: string) {
  const segments = folderPath
    .split("/")
    .map((segment) => segment.trim())
    .filter(Boolean);

  return `/${segments.join("/")}`;
}

function buildDropboxPathRootHeader(namespaceId: string | null | undefined) {
  if (!namespaceId) {
    return null;
  }

  return JSON.stringify({
    ".tag": "root",
    root: namespaceId,
  });
}

function parseGoogleRowReference(updatedRange: string | undefined, fallbackTab: string) {
  if (!updatedRange) {
    return `${fallbackTab}!A1`;
  }

  const match = updatedRange.match(/^([^!]+)!([A-Z]+)(\d+)/);

  if (!match) {
    return updatedRange;
  }

  return `${match[1]}!${match[2]}${match[3]}`;
}

function buildGoogleAppendRange(input: {
  sheetTab: string;
  appendRange: string | null | undefined;
}) {
  const appendRange = input.appendRange?.trim();

  if (!appendRange) {
    return `${input.sheetTab}!A:R`;
  }

  if (appendRange.includes("!")) {
    return appendRange;
  }

  return `${input.sheetTab}!${appendRange}`;
}

function parseBoundedA1Range(range: string) {
  const match = range.match(/^([^!]+!)?([A-Z]+)(\d+):([A-Z]+)(\d+)$/);

  if (!match) {
    return null;
  }

  return {
    startColumn: match[2],
    startRow: Number.parseInt(match[3], 10),
    endColumn: match[4],
    endRow: Number.parseInt(match[5], 10),
  };
}

function isFormRowEmpty(values: string[]) {
  const editableCells = values.slice(1);
  return editableCells.every((value) => value.trim().length === 0);
}

async function writeReceiptIntoBoundedRange(input: {
  accessToken: string;
  spreadsheetId: string;
  sheetTab: string;
  range: string;
  values: string[];
}) {
  const bounds = parseBoundedA1Range(input.range);

  if (!bounds) {
    return null;
  }

  const readRange = `${input.sheetTab}!${bounds.startColumn}${bounds.startRow}:${bounds.endColumn}${bounds.endRow}`;
  const readResponse = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      input.spreadsheetId,
    )}/values/${encodeURIComponent(readRange)}?majorDimension=ROWS`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${input.accessToken}`,
      },
    },
  );

  if (!readResponse.ok) {
    const body = await readResponse.text();
    throw new ReceiptsApiError(
      502,
      `Google Sheets read failed: ${readResponse.status} ${body}`,
    );
  }

  const grid = (await readResponse.json()) as {
    values?: string[][];
  };
  const rows = grid.values ?? [];
  const capacity = bounds.endRow - bounds.startRow + 1;

  let targetRow: number | null = null;

  for (let index = 0; index < capacity; index += 1) {
    const rowNumber = bounds.startRow + index;
    const rowValues = (rows[index] ?? []).map((value) => String(value ?? ""));

    if (isFormRowEmpty(rowValues)) {
      targetRow = rowNumber;
      break;
    }
  }

  if (!targetRow) {
    throw new ReceiptsApiError(
      400,
      `Google Sheets form range ${readRange} is full`,
    );
  }

  const updateRange = `${input.sheetTab}!${bounds.startColumn}${targetRow}:${bounds.endColumn}${targetRow}`;
  const updateResponse = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      input.spreadsheetId,
    )}/values/${encodeURIComponent(updateRange)}?valueInputOption=USER_ENTERED`,
    {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${input.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        range: updateRange,
        majorDimension: "ROWS",
        values: [input.values],
      }),
    },
  );

  if (!updateResponse.ok) {
    const body = await updateResponse.text();
    throw new ReceiptsApiError(
      502,
      `Google Sheets bounded write failed: ${updateResponse.status} ${body}`,
    );
  }

  const result = (await updateResponse.json()) as {
    updatedRange?: string;
  };

  return {
    spreadsheetId: input.spreadsheetId,
    sheetTab: input.sheetTab,
    rowReference: `${input.sheetTab}!${bounds.startColumn}${targetRow}`,
    updatedRange: result.updatedRange ?? updateRange,
    mode: "bounded-update" as const,
  };
}

function buildReceiptExplanation(receipt: HydratedReceipt) {
  return [receipt.vendor, receipt.note].filter(Boolean).join(" - ");
}

const EXPENSE_CODE_COLUMN_MAP: Record<string, string> = {
  "102": "G",
  "107": "H",
  "112": "I",
  "119": "J",
  "101": "K",
  "130": "L",
  "138": "M",
  "180": "N",
  "181": "O",
  "183": "P",
  "184": "Q",
  "204": "R",
};

function buildSheetRowValues(input: {
  receipt: HydratedReceipt;
  amount: string;
}) {
  const valuesByColumn: Record<string, string> = {
    A: "",
    B: input.receipt.receiptDate?.toISOString().slice(0, 10) ?? "",
    C: buildReceiptExplanation(input.receipt),
    D: "",
    E: input.amount,
    F: "",
    G: "",
    H: "",
    I: "",
    J: "",
    K: "",
    L: "",
    M: "",
    N: "",
    O: "",
    P: "",
    Q: "",
    R: "",
  };

  const expenseColumn = EXPENSE_CODE_COLUMN_MAP[input.receipt.expenseCode ?? ""];

  if (!expenseColumn) {
    throw new ReceiptsApiError(
      400,
      `Receipt expense code ${input.receipt.expenseCode ?? "unknown"} is not mapped to a Google Sheets column`,
    );
  }

  valuesByColumn[expenseColumn] = input.amount;

  return [
    valuesByColumn.A,
    valuesByColumn.B,
    valuesByColumn.C,
    valuesByColumn.D,
    valuesByColumn.E,
    valuesByColumn.F,
    valuesByColumn.G,
    valuesByColumn.H,
    valuesByColumn.I,
    valuesByColumn.J,
    valuesByColumn.K,
    valuesByColumn.L,
    valuesByColumn.M,
    valuesByColumn.N,
    valuesByColumn.O,
    valuesByColumn.P,
    valuesByColumn.Q,
    valuesByColumn.R,
  ];
}

async function getAttemptCount(receiptId: string, syncType: SyncType) {
  const count = await db.receiptSyncEvent.count({
    where: {
      receiptId,
      syncType,
    },
  });

  return count + 1;
}

export async function recordSyncEvent(input: {
  receiptId: string;
  syncType: SyncType;
  status: SyncStatus;
  requestPayloadJson?: unknown;
  responsePayloadJson?: unknown;
  errorMessage?: string | null;
}) {
  return db.receiptSyncEvent.create({
    data: {
      receiptId: input.receiptId,
      syncType: input.syncType,
      status: input.status,
      requestPayloadJson: input.requestPayloadJson as object | undefined,
      responsePayloadJson: input.responsePayloadJson as object | undefined,
      errorMessage: input.errorMessage ?? null,
      attemptCount: await getAttemptCount(input.receiptId, input.syncType),
    },
  });
}

export async function saveReceiptToDropboxStub(receipt: HydratedReceipt) {
  const integration = receipt.project.integration;

  if (!integration?.dropboxFolderPath) {
    throw new ReceiptsApiError(400, "Project Dropbox destination is not configured");
  }

  if (!receipt.storageObjectKey || !receipt.finalFilename) {
    throw new ReceiptsApiError(400, "Receipt is missing file or filename metadata");
  }

  const requestPayload = {
    sourceStorageObjectKey: receipt.storageObjectKey,
    dropboxFolderPath: integration.dropboxFolderPath,
    finalFilename: receipt.finalFilename,
  };

  const result = await mirrorReceiptIntoDropbox(requestPayload);

  await recordSyncEvent({
    receiptId: receipt.id,
    syncType: SyncType.DROPBOX,
    status: SyncStatus.SUCCESS,
    requestPayloadJson: requestPayload,
    responsePayloadJson: result,
  });

  return result;
}

export async function appendReceiptToGoogleSheetStub(receipt: HydratedReceipt) {
  const integration = receipt.project.integration;

  if (!integration?.googleSpreadsheetId || !integration.googleSheetTab) {
    throw new ReceiptsApiError(400, "Project Google Sheet destination is not configured");
  }

  if (
    !receipt.amount ||
    !receipt.vendor ||
    !receipt.dropboxPath ||
    !receipt.expenseCode ||
    !receipt.expenseLabel
  ) {
    throw new ReceiptsApiError(400, "Receipt is missing fields required for ledger sync");
  }

  const amount = receipt.amount.toString();
  const row = {
    receiptId: receipt.id,
    projectName: receipt.project.name,
    vendor: receipt.vendor,
    receiptDate: receipt.receiptDate?.toISOString() ?? null,
    amount,
    expenseCode: receipt.expenseCode,
    expenseLabel: receipt.expenseLabel,
    currency: receipt.currency,
    note: receipt.note,
    submittedByEmail: receipt.submittedBy.email,
    submittedByName: receipt.submittedBy.name,
    dropboxPath: receipt.dropboxPath,
    finalFilename: receipt.finalFilename,
    createdAt: receipt.createdAt.toISOString(),
    sheetValues: buildSheetRowValues({
      receipt,
      amount,
    }),
  };

  const result = await appendLedgerRow({
    spreadsheetId: integration.googleSpreadsheetId,
    sheetTab: integration.googleSheetTab,
    row,
  });

  await recordSyncEvent({
    receiptId: receipt.id,
    syncType: SyncType.GOOGLE_SHEET,
    status: SyncStatus.SUCCESS,
    requestPayloadJson: {
      spreadsheetId: integration.googleSpreadsheetId,
      sheetTab: integration.googleSheetTab,
      row,
    },
    responsePayloadJson: result,
  });

  return {
    ...result,
    spreadsheetId: integration.googleSpreadsheetId,
    sheetTab: integration.googleSheetTab,
  };
}

export async function saveReceiptToDropbox(receipt: HydratedReceipt) {
  if (!(await isDropboxProviderConfigured())) {
    return saveReceiptToDropboxStub(receipt);
  }

  const integration = receipt.project.integration;
  const providerConfig = await getDropboxProviderConfig();

  if (!integration?.dropboxFolderPath) {
    throw new ReceiptsApiError(400, "Project Dropbox destination is not configured");
  }

  if (!receipt.storageObjectKey || !receipt.finalFilename) {
    throw new ReceiptsApiError(400, "Receipt is missing file or filename metadata");
  }

  const accessToken = await getDropboxAccessToken();
  const stored = await readStoredReceipt(receipt.storageObjectKey);
  const normalizedFolderPath = normalizeDropboxFolderPath(
    integration.dropboxFolderPath,
  );
  const dropboxTargetPath = `${normalizedFolderPath}/${receipt.finalFilename}`;
  const requestPayload = {
    path: dropboxTargetPath,
    mode: "add",
    autorename: true,
    mute: false,
    strict_conflict: false,
  };
  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/octet-stream",
    "Dropbox-API-Arg": JSON.stringify(requestPayload),
  };
  const pathRoot =
    providerConfig.pathRoot ??
    buildDropboxPathRootHeader(integration.dropboxNamespaceId);
  const selectAdmin = providerConfig.selectAdmin;

  if (pathRoot) {
    headers["Dropbox-API-Path-Root"] = pathRoot;
  }

  if (selectAdmin) {
    headers["Dropbox-API-Select-Admin"] = selectAdmin;
  }

  const response = await fetch("https://content.dropboxapi.com/2/files/upload", {
    method: "POST",
    headers,
    body: stored.bytes,
  });

  if (!response.ok) {
    const body = await response.text();
    throw new ReceiptsApiError(
      502,
      `Dropbox upload failed: ${response.status} ${body}`,
    );
  }

  const result = (await response.json()) as {
    id?: string;
    name?: string;
    path_display?: string;
    path_lower?: string;
  };

  await recordSyncEvent({
    receiptId: receipt.id,
    syncType: SyncType.DROPBOX,
    status: SyncStatus.SUCCESS,
    requestPayloadJson: {
      ...requestPayload,
      hasPathRoot: Boolean(pathRoot),
      hasSelectAdmin: Boolean(selectAdmin),
    },
    responsePayloadJson: result,
  });

  return {
    dropboxPath: result.path_display ?? dropboxTargetPath,
    fileId: result.id ?? null,
    name: result.name ?? receipt.finalFilename,
  };
}

export async function appendReceiptToGoogleSheet(receipt: HydratedReceipt) {
  if (!(await isGoogleSheetsProviderConfigured())) {
    return appendReceiptToGoogleSheetStub(receipt);
  }

  const integration = receipt.project.integration;

  if (!integration?.googleSpreadsheetId || !integration.googleSheetTab) {
    throw new ReceiptsApiError(400, "Project Google Sheet destination is not configured");
  }

  if (
    !receipt.amount ||
    !receipt.vendor ||
    !receipt.dropboxPath ||
    !receipt.expenseCode ||
    !receipt.expenseLabel
  ) {
    throw new ReceiptsApiError(400, "Receipt is missing fields required for ledger sync");
  }

  const accessToken = await getGoogleSheetsAccessToken();
  const range = buildGoogleAppendRange({
    sheetTab: integration.googleSheetTab,
    appendRange: integration.googleAppendRange,
  });
  const amount = receipt.amount.toString();
  const values = buildSheetRowValues({
    receipt,
    amount,
  });
  const boundedWrite = await writeReceiptIntoBoundedRange({
    accessToken,
    spreadsheetId: integration.googleSpreadsheetId,
    sheetTab: integration.googleSheetTab,
    range,
    values,
  });

  if (boundedWrite) {
    await recordSyncEvent({
      receiptId: receipt.id,
      syncType: SyncType.GOOGLE_SHEET,
      status: SyncStatus.SUCCESS,
      requestPayloadJson: {
        spreadsheetId: integration.googleSpreadsheetId,
        range,
        values,
        mode: boundedWrite.mode,
      },
      responsePayloadJson: boundedWrite,
    });

    return boundedWrite;
  }

  const response = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      integration.googleSpreadsheetId,
    )}/values/${encodeURIComponent(
      range,
    )}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        values: [values],
      }),
    },
  );

  if (!response.ok) {
    const body = await response.text();
    throw new ReceiptsApiError(
      502,
      `Google Sheets append failed: ${response.status} ${body}`,
    );
  }

  const result = (await response.json()) as {
    updates?: {
      updatedRange?: string;
      updatedRows?: number;
    };
    tableRange?: string;
    spreadsheetId?: string;
  };
  const rowReference = parseGoogleRowReference(
    result.updates?.updatedRange,
    integration.googleSheetTab,
  );

  await recordSyncEvent({
    receiptId: receipt.id,
    syncType: SyncType.GOOGLE_SHEET,
    status: SyncStatus.SUCCESS,
    requestPayloadJson: {
      spreadsheetId: integration.googleSpreadsheetId,
      range,
      values,
    },
    responsePayloadJson: result,
  });

  return {
    spreadsheetId: integration.googleSpreadsheetId,
    sheetTab: integration.googleSheetTab,
    rowReference,
    updatedRange: result.updates?.updatedRange ?? null,
  };
}
