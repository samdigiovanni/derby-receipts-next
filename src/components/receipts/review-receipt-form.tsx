"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { DeleteReceiptButton } from "@/components/receipts/delete-receipt-button";
import {
  EXPENSE_CODE_OPTIONS,
  getExpenseDisplayLabel,
} from "@/lib/receipts/expense-codes";

type ReceiptForReview = {
  id: string;
  status: string;
  vendor: string | null;
  receiptDate: string | null;
  amount: string | null;
  ocrAmountConfidence: number | null;
  ocrAmountSourceLabel: string | null;
  expenseCode: string | null;
  expenseLabel: string | null;
  currency: string | null;
  note: string | null;
  finalFilename: string | null;
  project: {
    name: string;
  };
  destination: {
    dropboxFolderPath: string | null;
    googleSpreadsheetName: string | null;
    googleSheetTab: string | null;
    isReady: boolean;
  } | null;
  capabilities: {
    canEdit: boolean;
    canDelete: boolean;
  };
};

type ReviewReceiptFormProps = {
  receipt: ReceiptForReview;
  backHref: string;
};

export function ReviewReceiptForm({
  receipt,
  backHref,
}: ReviewReceiptFormProps) {
  const router = useRouter();
  const [vendor, setVendor] = useState(receipt.vendor ?? "");
  const [receiptDate, setReceiptDate] = useState(
    receipt.receiptDate ? receipt.receiptDate.slice(0, 10) : "",
  );
  const [amount, setAmount] = useState(receipt.amount ?? "");
  const [expenseCode, setExpenseCode] = useState(receipt.expenseCode ?? "");
  const [currency, setCurrency] = useState(receipt.currency ?? "USD");
  const [note, setNote] = useState(receipt.note ?? "");
  const [error, setError] = useState<string | null>(null);
  const [stage, setStage] = useState("Review extracted details");
  const [isPending, startTransition] = useTransition();

  const destinationReady = Boolean(receipt.destination?.isReady);
  const canEdit = receipt.capabilities.canEdit;
  const canDelete = receipt.capabilities.canDelete;
  const saveLabel = useMemo(() => {
    if (!canEdit) {
      return "Receipt already finalized";
    }

    if (!destinationReady) {
      return "Admin setup required before saving";
    }

    return isPending ? "Saving receipt..." : "Save receipt";
  }, [canEdit, destinationReady, isPending]);

  const amountGuidance = useMemo(() => {
    if (!receipt.ocrAmountSourceLabel && receipt.ocrAmountConfidence == null) {
      return null;
    }

    if (
      receipt.ocrAmountConfidence != null &&
      receipt.ocrAmountConfidence < 0.72
    ) {
      if (receipt.ocrAmountSourceLabel === "a fallback estimate") {
        return "We could not confidently find the final total on the receipt. Double-check the amount before saving.";
      }

      return `Low-confidence total detection from ${receipt.ocrAmountSourceLabel}. Please double-check the amount before saving.`;
    }

    if (receipt.ocrAmountSourceLabel) {
      return `Detected from ${receipt.ocrAmountSourceLabel}.`;
    }

    return "Detected from the receipt total.";
  }, [receipt.ocrAmountConfidence, receipt.ocrAmountSourceLabel]);

  function handleSubmit() {
    if (!canEdit) {
      setError("This receipt is already finalized. Create a new receipt if you need a new Dropbox or tracker entry.");
      return;
    }

    if (!vendor.trim() || !receiptDate || !amount.trim() || !expenseCode) {
      setError("Vendor, date, amount, and expense code are all required before saving.");
      return;
    }

    setError(null);

    startTransition(async () => {
      try {
        setStage("Confirming receipt details");
        const confirmResponse = await fetch(`/api/receipts/${receipt.id}/confirm`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            vendor: vendor.trim(),
            receiptDate,
            amount,
            expenseCode,
            currency,
            note,
          }),
        });

        const confirmPayload = (await confirmResponse.json()) as { error?: string };
        if (!confirmResponse.ok) {
          throw new Error(confirmPayload.error || "Receipt confirmation failed.");
        }

        setStage("Saving to Dropbox and tracker");
        const saveResponse = await fetch(`/api/receipts/${receipt.id}/save`, {
          method: "POST",
        });

        const savePayload = (await saveResponse.json()) as { error?: string };
        if (!saveResponse.ok) {
          throw new Error(savePayload.error || "Receipt save failed.");
        }

        router.push(backHref);
        router.refresh();
      } catch (submitError) {
        setStage("Review extracted details");
        setError(
          submitError instanceof Error
            ? submitError.message
            : "Something went wrong while saving the receipt.",
        );
      }
    });
  }

  return (
    <div className="grid gap-4">
      <div className="section-card-muted p-4">
        <div className="page-eyebrow">Review + save</div>
        <h2 className="mt-2 text-2xl font-semibold tracking-[-0.04em] text-[var(--ink)]">
          {receipt.finalFilename || "Save receipt to final destination"}
        </h2>
        <p className="mt-2 text-sm leading-6 text-[var(--ink-soft)]">
          {canEdit
            ? "Confirm the extracted values below, then we’ll save the receipt into the mapped Dropbox folder and append the petty-cash row."
            : "This receipt has already been finalized. You can review what was saved here, and only unfinished receipts can still be deleted."}
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
        <section className="section-card-muted p-4">
          <div className="page-eyebrow">Receipt details</div>
          <div className="mt-4 grid gap-4">
            <label className="grid gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                Vendor
              </span>
              <input
                value={vendor}
                onChange={(event) => setVendor(event.target.value)}
                disabled={!canEdit}
                className="min-h-12 rounded-[1rem] border border-[var(--line)] bg-white px-4 text-[var(--ink)] outline-none transition focus:border-[var(--derby-red)]"
              />
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-2">
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                  Receipt date
                </span>
                <input
                  type="date"
                  value={receiptDate}
                  onChange={(event) => setReceiptDate(event.target.value)}
                  disabled={!canEdit}
                  className="min-h-12 rounded-[1rem] border border-[var(--line)] bg-white px-4 text-[var(--ink)] outline-none transition focus:border-[var(--derby-red)]"
                />
              </label>

              <label className="grid gap-2">
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                  Amount
                </span>
                <input
                  inputMode="decimal"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  disabled={!canEdit}
                  className="min-h-12 rounded-[1rem] border border-[var(--line)] bg-white px-4 text-[var(--ink)] outline-none transition focus:border-[var(--derby-red)]"
                />
                {amountGuidance ? (
                  <span className="text-xs leading-5 text-[var(--ink-soft)]">
                    {amountGuidance}
                  </span>
                ) : null}
              </label>
            </div>

            <label className="grid gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                Expense code
              </span>
              <select
                value={expenseCode}
                onChange={(event) => setExpenseCode(event.target.value)}
                disabled={!canEdit}
                className="min-h-12 rounded-[1rem] border border-[var(--line)] bg-white px-4 text-[var(--ink)] outline-none transition focus:border-[var(--derby-red)]"
              >
                <option value="">Select accounting code</option>
                {EXPENSE_CODE_OPTIONS.map((option) => (
                  <option key={option.code} value={option.code}>
                    {getExpenseDisplayLabel(option.code)}
                  </option>
                ))}
              </select>
            </label>

            <label className="grid gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                Currency
              </span>
              <input
                value={currency}
                onChange={(event) => setCurrency(event.target.value.toUpperCase())}
                disabled={!canEdit}
                className="min-h-12 rounded-[1rem] border border-[var(--line)] bg-white px-4 text-[var(--ink)] outline-none transition focus:border-[var(--derby-red)]"
              />
            </label>

            <label className="grid gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                Note
              </span>
              <textarea
                value={note}
                onChange={(event) => setNote(event.target.value)}
                disabled={!canEdit}
                className="min-h-[120px] rounded-[1rem] border border-[var(--line)] bg-white px-4 py-3 text-sm leading-6 text-[var(--ink)] outline-none transition focus:border-[var(--derby-red)]"
              />
            </label>
          </div>
        </section>

        <section className="grid gap-4">
          <div className="section-card-muted p-4">
            <div className="page-eyebrow">Project</div>
            <div className="mt-3 text-lg font-semibold tracking-[-0.03em] text-[var(--ink)]">
              {receipt.project.name}
            </div>
            <div className="mt-4 space-y-3 text-sm leading-6 text-[var(--ink-soft)]">
              <p>
                <span className="font-semibold text-[var(--ink)]">Expense code:</span>{" "}
                {expenseCode ? getExpenseDisplayLabel(expenseCode) : "Required before save"}
              </p>
              <p>
                <span className="font-semibold text-[var(--ink)]">Dropbox:</span>{" "}
                {receipt.destination?.dropboxFolderPath || "Not configured yet"}
              </p>
              <p>
                <span className="font-semibold text-[var(--ink)]">Google Sheet:</span>{" "}
                {receipt.destination?.googleSpreadsheetName || "Not configured yet"}
                {receipt.destination?.googleSheetTab
                  ? ` / ${receipt.destination.googleSheetTab}`
                  : ""}
              </p>
            </div>
          </div>

          <div className="section-card-muted p-4">
            <div className="page-eyebrow">Readiness</div>
            <div className="mt-3 text-sm leading-6 text-[var(--ink-soft)]">
              {destinationReady
                ? "This project is mapped and ready to save into Dropbox and the petty-cash tracker."
                : "This project still needs admin setup before receipts can be saved end to end."}
            </div>
          </div>
        </section>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          onClick={() => router.push(backHref)}
          className="inline-flex min-h-12 items-center justify-center rounded-full border border-[var(--line-strong)] bg-white px-6 text-sm font-semibold uppercase tracking-[0.14em] text-[var(--ink)] transition hover:-translate-y-px"
        >
          Back to receipts
        </button>

        <button
          type="button"
          disabled={!destinationReady || isPending || !canEdit}
          onClick={handleSubmit}
          className="inline-flex min-h-12 items-center justify-center rounded-full bg-[var(--derby-red)] px-6 text-sm font-semibold uppercase tracking-[0.14em] text-white transition hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-60"
        >
          {saveLabel}
        </button>
      </div>

      {canDelete ? (
        <div className="flex justify-end">
          <DeleteReceiptButton
            receiptId={receipt.id}
            redirectHref={backHref}
            variant="danger"
          />
        </div>
      ) : null}

      <div className="text-sm leading-6 text-[var(--ink-soft)]">
        <span className="font-semibold text-[var(--ink)]">Progress:</span> {stage}
      </div>

      {error ? (
        <div className="rounded-[1rem] border border-[rgba(232,104,89,0.26)] bg-[rgba(232,104,89,0.08)] px-4 py-3 text-sm text-[var(--ink)]">
          {error}
        </div>
      ) : null}
    </div>
  );
}
