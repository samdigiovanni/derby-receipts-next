import { NextRequest, NextResponse } from "next/server";
import {
  assertReceiptAccess,
  deleteReceipt,
  serializeReceipt,
} from "@/lib/receipts/receipts";
import { requireSessionUser, toErrorResponse } from "@/lib/receipts/auth";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{
    receiptId: string;
  }>;
};

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const user = await requireSessionUser();
    const { receiptId } = await context.params;
    const receipt = await assertReceiptAccess(receiptId, user);

    return NextResponse.json({
      receipt: serializeReceipt(receipt),
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    const user = await requireSessionUser();
    const { receiptId } = await context.params;
    await deleteReceipt({ receiptId, user });

    return NextResponse.json({
      ok: true,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
