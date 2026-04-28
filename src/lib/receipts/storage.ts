import { mkdir, readFile, writeFile, copyFile } from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";

const storageRoot =
  process.env.RECEIPTS_STORAGE_ROOT ??
  (process.env.VERCEL
    ? path.join("/tmp", ".receipts-storage")
    : path.join(process.cwd(), ".receipts-storage"));

function sanitizeSegment(value: string) {
  return value
    .trim()
    .replace(/[<>:"\\|?*\u0000-\u001F]/g, "-")
    .replace(/\s+/g, " ")
    .replace(/^\.+$/, "item")
    .slice(0, 120);
}

function sanitizePathLike(value: string) {
  return value
    .split("/")
    .map((segment) => sanitizeSegment(segment || "item"))
    .filter(Boolean);
}

export function sanitizeFilename(filename: string) {
  const trimmed = filename.trim() || "uploaded-receipt";
  const ext = path.extname(trimmed);
  const basename = path.basename(trimmed, ext);
  const safeBase = sanitizeSegment(basename) || "uploaded-receipt";
  const safeExt = sanitizeSegment(ext.replace(/^\./, "")) || "bin";

  return `${safeBase}.${safeExt}`;
}

export function buildRawStorageObjectKey(receiptId: string, filename: string) {
  return path.posix.join("receipts", "raw", receiptId, sanitizeFilename(filename));
}

function resolveStoragePath(storageObjectKey: string) {
  const safeSegments = sanitizePathLike(storageObjectKey);
  return path.join(storageRoot, ...safeSegments);
}

export async function persistReceiptUpload(input: {
  receiptId: string;
  file: File;
}) {
  const originalFilename = sanitizeFilename(input.file.name || "uploaded-receipt");
  const storageObjectKey = buildRawStorageObjectKey(
    input.receiptId,
    originalFilename,
  );
  const absolutePath = resolveStoragePath(storageObjectKey);
  const bytes = Buffer.from(await input.file.arrayBuffer());

  await mkdir(path.dirname(absolutePath), { recursive: true });
  await writeFile(absolutePath, bytes);

  return {
    originalFilename,
    storageObjectKey,
    absolutePath,
    bytes,
    sizeBytes: bytes.byteLength,
    mimeType: input.file.type || null,
  };
}

export async function readStoredReceipt(storageObjectKey: string) {
  const absolutePath = resolveStoragePath(storageObjectKey);

  try {
    const bytes = await readFile(absolutePath);

    return {
      absolutePath,
      bytes,
    };
  } catch (fileError) {
    const stored = await db.receipt.findFirst({
      where: { storageObjectKey },
      select: {
        storageBytes: true,
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    if (stored?.storageBytes) {
      return {
        absolutePath,
        bytes: Buffer.from(stored.storageBytes),
      };
    }

    throw fileError;
  }
}

export async function mirrorReceiptIntoDropbox(input: {
  sourceStorageObjectKey: string;
  dropboxFolderPath: string;
  finalFilename: string;
}) {
  const sourcePath = resolveStoragePath(input.sourceStorageObjectKey);
  const folderSegments = sanitizePathLike(input.dropboxFolderPath);
  const safeFilename = sanitizeFilename(input.finalFilename);
  const mirrorPath = path.join(
    storageRoot,
    "dropbox-mirror",
    ...folderSegments,
    safeFilename,
  );

  await mkdir(path.dirname(mirrorPath), { recursive: true });
  await copyFile(sourcePath, mirrorPath);

  return {
    mirrorPath,
    dropboxPath: path.posix.join(input.dropboxFolderPath, safeFilename),
  };
}

export async function appendLedgerRow(input: {
  spreadsheetId: string;
  sheetTab: string;
  row: Record<string, unknown>;
}) {
  const safeSpreadsheetId = sanitizeSegment(input.spreadsheetId) || "spreadsheet";
  const safeSheetTab = sanitizeSegment(input.sheetTab) || "Sheet1";
  const ledgerPath = path.join(
    storageRoot,
    "google-sheets-mirror",
    safeSpreadsheetId,
    `${safeSheetTab}.jsonl`,
  );

  await mkdir(path.dirname(ledgerPath), { recursive: true });

  let lineCount = 0;

  try {
    const existing = await readFile(ledgerPath, "utf8");
    lineCount = existing
      .split("\n")
      .filter((line) => line.trim().length > 0).length;
  } catch {
    lineCount = 0;
  }

  const nextLine = lineCount + 1;
  const rowReference = `${input.sheetTab}!A${nextLine}`;
  const payload = JSON.stringify({
    rowReference,
    ...input.row,
  });

  await writeFile(ledgerPath, `${payload}\n`, { flag: "a" });

  return {
    ledgerPath,
    rowReference,
  };
}
