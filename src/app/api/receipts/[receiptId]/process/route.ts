import { NextRequest, NextResponse } from "next/server";
import { ReceiptStatus } from "@prisma/client";
import { db } from "@/lib/db";
import {
  ReceiptsApiError,
  requireSessionUser,
  toErrorResponse,
} from "@/lib/receipts/auth";
import {
  applyReceiptExtraction,
  assertReceiptAccess,
  serializeReceipt,
} from "@/lib/receipts/receipts";
import { extractReceiptData } from "@/lib/receipts/ocr";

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

    if (!existing.originalFilename || !existing.storageObjectKey) {
      throw new ReceiptsApiError(
        400,
        "Receipt upload must be completed before processing",
      );
    }

    await db.receipt.update({
      where: { id: receiptId },
      data: {
        status: ReceiptStatus.PROCESSING,
      },
    });

    const extraction = await extractReceiptData({
      storageObjectKey: existing.storageObjectKey,
      originalFilename: existing.originalFilename,
    });
    const processed = await applyReceiptExtraction({
      receiptId,
      ...extraction,
    });

    return NextResponse.json({
      receipt: serializeReceipt(processed),
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
