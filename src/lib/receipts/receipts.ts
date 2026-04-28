import {
  Prisma,
  ProjectStatus,
  ReceiptStatus,
  SyncStatus,
  UploadSource,
} from "@prisma/client";
import { db } from "@/lib/db";
import { ReceiptsApiError } from "@/lib/receipts/auth";

type SessionUser = {
  id: string;
  email?: string | null;
  name?: string | null;
  role: "ADMIN" | "MEMBER";
};

export type HydratedReceipt = NonNullable<Awaited<ReturnType<typeof getReceiptById>>>;

export async function getAccessibleProjectForUser(
  projectId: string,
  user: SessionUser,
) {
  const project = await db.project.findUnique({
    where: { id: projectId },
    include: { integration: true },
  });

  if (!project) {
    throw new ReceiptsApiError(404, "Project not found");
  }

  if (
    user.role !== "ADMIN" &&
    (project.status !== ProjectStatus.ACTIVE || !project.visibleToUsers)
  ) {
    throw new ReceiptsApiError(403, "Project is not available to this user");
  }

  return project;
}

export async function createReceiptDraft(input: {
  projectId: string;
  uploadSource: UploadSource;
  note?: string | null;
  userId: string;
}) {
  const created = await db.receipt.create({
    data: {
      projectId: input.projectId,
      uploadSource: input.uploadSource,
      note: input.note ?? null,
      submittedByUserId: input.userId,
      status: ReceiptStatus.DRAFT,
    },
  });

  const receipt = await getReceiptById(created.id);

  if (!receipt) {
    throw new ReceiptsApiError(500, "Receipt draft could not be loaded");
  }

  return receipt;
}

export async function getReceiptById(receiptId: string) {
  return db.receipt.findUnique({
    where: { id: receiptId },
    include: {
      project: {
        include: {
          integration: true,
        },
      },
      submittedBy: true,
      confirmedBy: true,
      pettyCashEntry: true,
      syncEvents: {
        orderBy: { createdAt: "desc" },
      },
    },
  });
}

export async function assertReceiptAccess(receiptId: string, user: SessionUser) {
  const receipt = await getReceiptById(receiptId);

  if (!receipt) {
    throw new ReceiptsApiError(404, "Receipt not found");
  }

  if (user.role !== "ADMIN" && receipt.submittedByUserId !== user.id) {
    throw new ReceiptsApiError(403, "You do not have access to this receipt");
  }

  return receipt;
}

export function canEditReceipt(receipt: Pick<HydratedReceipt, "status">) {
  return (
    receipt.status === ReceiptStatus.READY_FOR_REVIEW ||
    receipt.status === ReceiptStatus.SYNC_FAILED
  );
}

export function canDeleteReceipt(
  receipt: Pick<HydratedReceipt, "status" | "dropboxStatus" | "sheetStatus">,
) {
  if (receipt.status === ReceiptStatus.SAVING) {
    return false;
  }

  if (
    receipt.dropboxStatus === SyncStatus.SUCCESS ||
    receipt.sheetStatus === SyncStatus.SUCCESS
  ) {
    return false;
  }

  return (
    receipt.status === ReceiptStatus.DRAFT ||
    receipt.status === ReceiptStatus.UPLOADED ||
    receipt.status === ReceiptStatus.PROCESSING ||
    receipt.status === ReceiptStatus.READY_FOR_REVIEW ||
    receipt.status === ReceiptStatus.SYNC_FAILED
  );
}

export async function listReceiptsForProject(input: {
  projectId: string;
  user: SessionUser;
}) {
  await getAccessibleProjectForUser(input.projectId, input.user);

  return db.receipt.findMany({
    where: {
      projectId: input.projectId,
      ...(input.user.role === "ADMIN"
        ? {}
        : {
            submittedByUserId: input.user.id,
          }),
    },
    include: {
      project: {
        include: {
          integration: true,
        },
      },
      submittedBy: true,
      confirmedBy: true,
      pettyCashEntry: true,
      syncEvents: {
        orderBy: { createdAt: "desc" },
      },
    },
    orderBy: [{ createdAt: "desc" }],
  });
}

export async function deleteReceipt(input: {
  receiptId: string;
  user: SessionUser;
}) {
  const receipt = await assertReceiptAccess(input.receiptId, input.user);

  if (!canDeleteReceipt(receipt)) {
    throw new ReceiptsApiError(
      400,
      "This receipt can no longer be deleted because it has already started saving to Dropbox or the tracker.",
    );
  }

  await db.receipt.delete({
    where: { id: input.receiptId },
  });

  return receipt;
}

export async function markReceiptUploaded(input: {
  receiptId: string;
  originalFilename: string;
  storageObjectKey: string;
  storageBytes: Uint8Array;
  storageMimeType?: string | null;
  storageSizeBytes: number;
}) {
  await db.receipt.update({
    where: { id: input.receiptId },
    data: {
      originalFilename: input.originalFilename,
      storageObjectKey: input.storageObjectKey,
      storageBytes: Buffer.from(input.storageBytes),
      storageMimeType: input.storageMimeType ?? null,
      storageSizeBytes: input.storageSizeBytes,
      status: ReceiptStatus.UPLOADED,
    },
  });

  const receipt = await getReceiptById(input.receiptId);

  if (!receipt) {
    throw new ReceiptsApiError(500, "Uploaded receipt could not be loaded");
  }

  return receipt;
}

export function buildProposedFilename(input: {
  projectName: string;
  vendor: string;
  amount: string;
  extension: string;
  receiptDate: Date;
}) {
  const date = input.receiptDate.toISOString().slice(0, 10);
  const projectToken = input.projectName.split("-")[0]?.trim() || input.projectName;
  const vendorToken = input.vendor.replace(/\s+/g, "-");
  const amountToken = input.amount.replace(".", "-");

  return `${date}_${projectToken}_${vendorToken}_${amountToken}.${input.extension}`;
}

function buildFinalFilenameForReceipt(input: {
  projectName: string;
  originalFilename: string | null;
  vendor: string;
  amount: Prisma.Decimal | string;
  receiptDate: Date;
}) {
  const extension =
    input.originalFilename?.split(".").pop()?.toLowerCase() || "jpg";

  return buildProposedFilename({
    projectName: input.projectName,
    vendor: input.vendor,
    amount:
      input.amount instanceof Prisma.Decimal
        ? input.amount.toFixed(2)
        : input.amount,
    extension,
    receiptDate: input.receiptDate,
  });
}

export async function applyReceiptExtraction(input: {
  receiptId: string;
  vendor: string;
  receiptDate: Date;
  amount: Prisma.Decimal;
  currency: string;
  amountConfidence?: number | null;
  amountSourceLabel?: string | null;
  note?: string | null;
}) {
  const existing = await getReceiptById(input.receiptId);

  if (!existing) {
    throw new ReceiptsApiError(404, "Receipt not found");
  }

  const finalFilename = buildFinalFilenameForReceipt({
    projectName: existing.project.name,
    originalFilename: existing.originalFilename,
    vendor: input.vendor,
    amount: input.amount,
    receiptDate: input.receiptDate,
  });

  await db.receipt.update({
    where: { id: input.receiptId },
    data: {
      status: ReceiptStatus.READY_FOR_REVIEW,
      vendor: input.vendor,
      receiptDate: input.receiptDate,
      amount: input.amount,
      ocrAmountConfidence: input.amountConfidence ?? null,
      ocrAmountSourceLabel: input.amountSourceLabel ?? null,
      currency: input.currency,
      note: input.note ?? existing.note ?? null,
      finalFilename,
      ocrStatus: SyncStatus.SUCCESS,
    },
  });

  const receipt = await getReceiptById(input.receiptId);

  if (!receipt) {
    throw new ReceiptsApiError(500, "Processed receipt could not be loaded");
  }

  return receipt;
}

export async function confirmReceiptDetails(input: {
  receiptId: string;
  confirmedByUserId: string;
  vendor: string;
  receiptDate: Date;
  amount: Prisma.Decimal;
  expenseCode: string;
  expenseLabel: string;
  currency: string;
  note?: string | null;
}) {
  const existing = await getReceiptById(input.receiptId);

  if (!existing) {
    throw new ReceiptsApiError(404, "Receipt not found");
  }

  if (
    existing.status !== ReceiptStatus.READY_FOR_REVIEW &&
    existing.status !== ReceiptStatus.SYNC_FAILED
  ) {
    throw new ReceiptsApiError(400, "Receipt is not ready to confirm");
  }

  const finalFilename = buildFinalFilenameForReceipt({
    projectName: existing.project.name,
    originalFilename: existing.originalFilename,
    vendor: input.vendor,
    amount: input.amount,
    receiptDate: input.receiptDate,
  });

  await db.receipt.update({
    where: { id: input.receiptId },
    data: {
      status: ReceiptStatus.READY_FOR_REVIEW,
      vendor: input.vendor,
      receiptDate: input.receiptDate,
      amount: input.amount,
      expenseCode: input.expenseCode,
      expenseLabel: input.expenseLabel,
      currency: input.currency,
      note: input.note ?? null,
      finalFilename,
      confirmedByUserId: input.confirmedByUserId,
      confirmedAt: new Date(),
    },
  });

  const receipt = await getReceiptById(input.receiptId);

  if (!receipt) {
    throw new ReceiptsApiError(500, "Confirmed receipt could not be loaded");
  }

  return receipt;
}

export async function markReceiptSaving(receiptId: string) {
  await db.receipt.update({
    where: { id: receiptId },
    data: {
      status: ReceiptStatus.SAVING,
      dropboxStatus: SyncStatus.PENDING,
      sheetStatus: SyncStatus.PENDING,
    },
  });

  const receipt = await getReceiptById(receiptId);

  if (!receipt) {
    throw new ReceiptsApiError(500, "Saving receipt could not be loaded");
  }

  return receipt;
}

export async function markDropboxSaved(input: {
  receiptId: string;
  dropboxPath: string;
}) {
  await db.receipt.update({
    where: { id: input.receiptId },
    data: {
      status: ReceiptStatus.SAVED_TO_DROPBOX,
      dropboxStatus: SyncStatus.SUCCESS,
      dropboxPath: input.dropboxPath,
    },
  });

  const receipt = await getReceiptById(input.receiptId);

  if (!receipt) {
    throw new ReceiptsApiError(500, "Dropbox-saved receipt could not be loaded");
  }

  return receipt;
}

export async function markReceiptSaved(input: {
  receiptId: string;
}) {
  await db.receipt.update({
    where: { id: input.receiptId },
    data: {
      status: ReceiptStatus.SAVED_TO_DROPBOX_AND_SHEET,
      dropboxStatus: SyncStatus.SUCCESS,
      sheetStatus: SyncStatus.SUCCESS,
      savedAt: new Date(),
    },
  });

  const receipt = await getReceiptById(input.receiptId);

  if (!receipt) {
    throw new ReceiptsApiError(500, "Saved receipt could not be loaded");
  }

  return receipt;
}

export async function markReceiptSyncFailed(input: {
  receiptId: string;
  dropboxStatus?: SyncStatus;
  sheetStatus?: SyncStatus;
}) {
  const data: {
    status: ReceiptStatus;
    dropboxStatus?: SyncStatus;
    sheetStatus?: SyncStatus;
  } = {
    status: ReceiptStatus.SYNC_FAILED,
  };

  if (input.dropboxStatus !== undefined) {
    data.dropboxStatus = input.dropboxStatus;
  }

  if (input.sheetStatus !== undefined) {
    data.sheetStatus = input.sheetStatus;
  }

  await db.receipt.update({
    where: { id: input.receiptId },
    data,
  });

  const receipt = await getReceiptById(input.receiptId);

  if (!receipt) {
    throw new ReceiptsApiError(500, "Failed receipt could not be loaded");
  }

  return receipt;
}

export async function upsertPettyCashEntry(input: {
  receiptId: string;
  projectId: string;
  googleSpreadsheetId: string;
  googleSheetTab: string;
  rowReference: string | null;
  submittedByUserId: string;
  vendor: string;
  receiptDate: Date | null;
  amount: Prisma.Decimal;
  expenseCode: string;
  expenseLabel: string;
  currency: string;
  note: string | null;
  dropboxPath: string;
}) {
  return db.pettyCashEntry.upsert({
    where: {
      receiptId: input.receiptId,
    },
    create: input,
    update: {
      googleSpreadsheetId: input.googleSpreadsheetId,
      googleSheetTab: input.googleSheetTab,
      rowReference: input.rowReference,
      vendor: input.vendor,
      receiptDate: input.receiptDate,
      amount: input.amount,
      expenseCode: input.expenseCode,
      expenseLabel: input.expenseLabel,
      currency: input.currency,
      note: input.note,
      dropboxPath: input.dropboxPath,
    },
  });
}

export function serializeReceipt(receipt: HydratedReceipt) {
  return {
    id: receipt.id,
    projectId: receipt.projectId,
    status: receipt.status,
    uploadSource: receipt.uploadSource,
    originalFilename: receipt.originalFilename,
    finalFilename: receipt.finalFilename,
    storageObjectKey: receipt.storageObjectKey,
    dropboxPath: receipt.dropboxPath,
    vendor: receipt.vendor,
    receiptDate: receipt.receiptDate?.toISOString() ?? null,
    amount: receipt.amount?.toString() ?? null,
    ocrAmountConfidence: receipt.ocrAmountConfidence,
    ocrAmountSourceLabel: receipt.ocrAmountSourceLabel,
    expenseCode: receipt.expenseCode,
    expenseLabel: receipt.expenseLabel,
    currency: receipt.currency,
    note: receipt.note,
    ocrStatus: receipt.ocrStatus,
    dropboxStatus: receipt.dropboxStatus,
    sheetStatus: receipt.sheetStatus,
    sheetRowReference: receipt.pettyCashEntry?.rowReference ?? null,
    createdAt: receipt.createdAt.toISOString(),
    confirmedAt: receipt.confirmedAt?.toISOString() ?? null,
    savedAt: receipt.savedAt?.toISOString() ?? null,
    submittedBy: {
      id: receipt.submittedBy.id,
      email: receipt.submittedBy.email,
      name: receipt.submittedBy.name,
    },
    confirmedBy: receipt.confirmedBy
      ? {
          id: receipt.confirmedBy.id,
          email: receipt.confirmedBy.email,
          name: receipt.confirmedBy.name,
        }
      : null,
    project: {
      id: receipt.project.id,
      name: receipt.project.name,
      internalCode: receipt.project.internalCode,
    },
    destination: receipt.project.integration
      ? {
          dropboxFolderPath: receipt.project.integration.dropboxFolderPath,
          googleSpreadsheetName: receipt.project.integration.googleSpreadsheetName,
          googleSheetTab: receipt.project.integration.googleSheetTab,
          googleAppendRange: receipt.project.integration.googleAppendRange,
          isReady: receipt.project.integration.isReady,
        }
      : null,
    syncEvents: receipt.syncEvents.map((event) => ({
      id: event.id,
      syncType: event.syncType,
      status: event.status,
      errorMessage: event.errorMessage,
      attemptCount: event.attemptCount,
      createdAt: event.createdAt.toISOString(),
    })),
    capabilities: {
      canEdit: canEditReceipt(receipt),
      canDelete: canDeleteReceipt(receipt),
    },
  };
}
