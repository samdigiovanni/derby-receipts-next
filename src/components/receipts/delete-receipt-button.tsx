"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

type DeleteReceiptButtonProps = {
  receiptId: string;
  redirectHref?: string;
  variant?: "inline" | "danger";
};

export function DeleteReceiptButton({
  receiptId,
  redirectHref,
  variant = "inline",
}: DeleteReceiptButtonProps) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const className =
    variant === "danger"
      ? "inline-flex min-h-12 items-center justify-center rounded-full border border-[rgba(232,104,89,0.3)] bg-white px-6 text-sm font-semibold uppercase tracking-[0.14em] text-[var(--derby-red)] transition hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-60"
      : "inline-flex min-h-12 items-center justify-center rounded-full border border-[var(--line-strong)] bg-white px-5 text-sm font-semibold uppercase tracking-[0.14em] text-[var(--ink)] transition hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-60";

  function handleDelete() {
    const confirmed = window.confirm(
      "Delete this receipt? This only works before the receipt has been finalized into Dropbox or the petty-cash tracker.",
    );

    if (!confirmed) {
      return;
    }

    setError(null);

    startTransition(async () => {
      try {
        const response = await fetch(`/api/receipts/${receiptId}`, {
          method: "DELETE",
        });

        const payload = (await response.json()) as { error?: string };

        if (!response.ok) {
          throw new Error(payload.error || "Receipt delete failed.");
        }

        if (redirectHref) {
          router.push(redirectHref);
        }

        router.refresh();
      } catch (deleteError) {
        setError(
          deleteError instanceof Error
            ? deleteError.message
            : "Something went wrong while deleting the receipt.",
        );
      }
    });
  }

  return (
    <div className="grid gap-2">
      <button
        type="button"
        onClick={handleDelete}
        disabled={isPending}
        className={className}
      >
        {isPending ? "Deleting..." : "Delete receipt"}
      </button>
      {error ? (
        <div className="text-sm leading-6 text-[var(--derby-red)]">{error}</div>
      ) : null}
    </div>
  );
}
