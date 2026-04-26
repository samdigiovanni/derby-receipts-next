import { NextRequest, NextResponse } from "next/server";
import { SyncStatus, SyncType } from "@prisma/client";
import {
  ReceiptsApiError,
  requireSessionUser,
  toErrorResponse,
} from "@/lib/receipts/auth";
import {
  assertReceiptAccess,
  markDropboxSaved,
  markReceiptSaved,
  markReceiptSaving,
  markReceiptSyncFailed,
  serializeReceipt,
  upsertPettyCashEntry,
} from "@/lib/receipts/receipts";
import {
  appendReceiptToGoogleSheet,
  recordSyncEvent,
  saveReceiptToDropbox,
} from "@/lib/receipts/sync";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{
    receiptId: string;
  }>;
};

export async function POST(_request: NextRequest, context: RouteContext) {
  try {
    const user = await requireSessionUser();
    const { receiptId } = await context.params;
    const existing = await assertReceiptAccess(receiptId, user);

    if (!existing.project.integration?.isReady) {
      throw new ReceiptsApiError(400, "Project integrations are not ready");
    }

    if (
      !existing.vendor ||
      !existing.amount ||
      !existing.finalFilename ||
      !existing.expenseCode ||
      !existing.expenseLabel
    ) {
      throw new ReceiptsApiError(400, "Receipt must be confirmed before saving");
    }

    const integration = existing.project.integration;

    if (
      !integration?.googleSpreadsheetId ||
      !integration.googleSheetTab ||
      !integration.dropboxFolderPath
    ) {
      throw new ReceiptsApiError(400, "Project destinations are incomplete");
    }

    let receipt =
      existing.dropboxStatus === SyncStatus.SUCCESS &&
      existing.sheetStatus !== SyncStatus.SUCCESS
        ? existing
        : await markReceiptSaving(receiptId);

    if (
      receipt.dropboxStatus !== SyncStatus.SUCCESS ||
      !receipt.dropboxPath
    ) {
      try {
        const dropboxResult = await saveReceiptToDropbox(receipt);
        receipt = await markDropboxSaved({
          receiptId,
          dropboxPath: dropboxResult.dropboxPath,
        });
      } catch (error) {
        await recordSyncEvent({
          receiptId,
          syncType: SyncType.DROPBOX,
          status: SyncStatus.FAILED,
          errorMessage:
            error instanceof Error ? error.message : "Dropbox sync failed",
        });
        const failed = await markReceiptSyncFailed({
          receiptId,
          dropboxStatus: SyncStatus.FAILED,
        });

        return NextResponse.json(
          {
            error:
              error instanceof Error ? error.message : "Dropbox sync failed",
            receipt: serializeReceipt(failed),
          },
          { status: 502 },
        );
      }
    }

    try {
      const sheetResult = await appendReceiptToGoogleSheet(receipt);

      await upsertPettyCashEntry({
        receiptId: receipt.id,
        projectId: receipt.projectId,
        googleSpreadsheetId: sheetResult.spreadsheetId,
        googleSheetTab: sheetResult.sheetTab,
        rowReference: sheetResult.rowReference,
        submittedByUserId: receipt.submittedByUserId,
        vendor: receipt.vendor!,
        receiptDate: receipt.receiptDate,
        amount: receipt.amount!,
        expenseCode: receipt.expenseCode!,
        expenseLabel: receipt.expenseLabel!,
        currency: receipt.currency,
        note: receipt.note,
        dropboxPath: receipt.dropboxPath!,
      });

      const saved = await markReceiptSaved({
        receiptId,
      });

      return NextResponse.json({
        receipt: serializeReceipt(saved),
      });
    } catch (error) {
      await recordSyncEvent({
        receiptId,
        syncType: SyncType.GOOGLE_SHEET,
        status: SyncStatus.FAILED,
        errorMessage:
          error instanceof Error ? error.message : "Google Sheet sync failed",
      });
      const failed = await markReceiptSyncFailed({
        receiptId,
        dropboxStatus: SyncStatus.SUCCESS,
        sheetStatus: SyncStatus.FAILED,
      });

      return NextResponse.json(
        {
          error:
            error instanceof Error ? error.message : "Google Sheet sync failed",
          receipt: serializeReceipt(failed),
        },
        { status: 502 },
      );
    }
  } catch (error) {
    return toErrorResponse(error);
  }
}
