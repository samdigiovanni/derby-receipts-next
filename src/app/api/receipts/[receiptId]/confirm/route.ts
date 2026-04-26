import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import {
  ReceiptsApiError,
  requireSessionUser,
  toErrorResponse,
} from "@/lib/receipts/auth";
import {
  assertReceiptAccess,
  confirmReceiptDetails,
  serializeReceipt,
} from "@/lib/receipts/receipts";
import {
  getExpenseLabelForCode,
  isValidExpenseCode,
} from "@/lib/receipts/expense-codes";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{
    receiptId: string;
  }>;
};

function parseReceiptDate(value: unknown) {
  if (typeof value !== "string" || !value.trim()) {
    throw new ReceiptsApiError(400, "receiptDate is required");
  }

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) {
    throw new ReceiptsApiError(400, "receiptDate must be a valid date");
  }

  return parsed;
}

function parseAmount(value: unknown) {
  if (typeof value !== "string" || !/^\d+(\.\d{1,2})?$/.test(value.trim())) {
    throw new ReceiptsApiError(400, "amount must be a decimal string");
  }

  return new Prisma.Decimal(value.trim());
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const user = await requireSessionUser();
    const { receiptId } = await context.params;
    await assertReceiptAccess(receiptId, user);

    const body = (await request.json()) as {
      vendor?: unknown;
      receiptDate?: unknown;
      amount?: unknown;
      expenseCode?: unknown;
      currency?: unknown;
      note?: unknown;
    };

    if (typeof body.vendor !== "string" || !body.vendor.trim()) {
      throw new ReceiptsApiError(400, "vendor is required");
    }

    if (typeof body.expenseCode !== "string" || !isValidExpenseCode(body.expenseCode)) {
      throw new ReceiptsApiError(400, "expenseCode must be a valid accounting code");
    }

    const expenseLabel = getExpenseLabelForCode(body.expenseCode);

    if (!expenseLabel) {
      throw new ReceiptsApiError(400, "expenseCode could not be resolved");
    }

    const currency =
      typeof body.currency === "string" && /^[A-Za-z]{3}$/.test(body.currency.trim())
        ? body.currency.trim().toUpperCase()
        : "USD";
    const note =
      body.note === null
        ? null
        : typeof body.note === "string" && body.note.trim()
          ? body.note.trim()
          : null;

    const receipt = await confirmReceiptDetails({
      receiptId,
      confirmedByUserId: user.id,
      vendor: body.vendor.trim(),
      receiptDate: parseReceiptDate(body.receiptDate),
      amount: parseAmount(body.amount),
      expenseCode: body.expenseCode,
      expenseLabel,
      currency,
      note,
    });

    return NextResponse.json({
      receipt: serializeReceipt(receipt),
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
