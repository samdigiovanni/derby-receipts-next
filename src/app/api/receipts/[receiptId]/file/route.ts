import { NextRequest, NextResponse } from "next/server";
import {
  ReceiptsApiError,
  requireSessionUser,
  toErrorResponse,
} from "@/lib/receipts/auth";
import {
  assertReceiptAccess,
  markReceiptUploaded,
  serializeReceipt,
} from "@/lib/receipts/receipts";
import { persistReceiptUpload } from "@/lib/receipts/storage";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{
    receiptId: string;
  }>;
};

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const user = await requireSessionUser();
    const { receiptId } = await context.params;
    await assertReceiptAccess(receiptId, user);

    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      throw new ReceiptsApiError(400, "A file field is required");
    }

    const stored = await persistReceiptUpload({
      receiptId,
      file,
    });

    const receipt = await markReceiptUploaded({
      receiptId,
      originalFilename: stored.originalFilename,
      storageObjectKey: stored.storageObjectKey,
      storageBytes: stored.bytes,
      storageMimeType: stored.mimeType,
      storageSizeBytes: stored.sizeBytes,
    });

    return NextResponse.json({
      receipt: serializeReceipt(receipt),
      upload: {
        filename: stored.originalFilename,
        mimeType: stored.mimeType,
        sizeBytes: stored.sizeBytes,
        storageObjectKey: stored.storageObjectKey,
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
