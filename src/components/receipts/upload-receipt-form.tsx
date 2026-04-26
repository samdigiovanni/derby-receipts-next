"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

type UploadMode = "FILE" | "CAMERA";

type UploadReceiptFormProps = {
  projectId: string;
  projectName: string;
};

export function UploadReceiptForm({
  projectId,
  projectName,
}: UploadReceiptFormProps) {
  const router = useRouter();
  const [mode, setMode] = useState<UploadMode>("FILE");
  const [note, setNote] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stage, setStage] = useState("Ready to add a receipt");
  const [isPending, startTransition] = useTransition();

  const acceptedLabel = useMemo(
    () => (mode === "CAMERA" ? "Use your camera or a recent photo." : "Upload a PDF or image file."),
    [mode],
  );

  function handleSubmit() {
    if (!file) {
      setError("Choose a receipt file before continuing.");
      return;
    }

    setError(null);

    startTransition(async () => {
      try {
        setStage("Creating receipt draft");
        const draftResponse = await fetch("/api/receipts", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            projectId,
            uploadSource: mode,
            note,
          }),
        });

        const draftPayload = (await draftResponse.json()) as {
          error?: string;
          receipt?: { id: string };
        };

        if (!draftResponse.ok || !draftPayload.receipt?.id) {
          throw new Error(draftPayload.error || "Receipt draft could not be created.");
        }

        const receiptId = draftPayload.receipt.id;

        setStage("Uploading receipt file");
        const formData = new FormData();
        formData.append("file", file);

        const fileResponse = await fetch(`/api/receipts/${receiptId}/file`, {
          method: "POST",
          body: formData,
        });

        const filePayload = (await fileResponse.json()) as { error?: string };
        if (!fileResponse.ok) {
          throw new Error(filePayload.error || "Receipt upload failed.");
        }

        setStage("Extracting receipt details");
        const processResponse = await fetch(`/api/receipts/${receiptId}/process`, {
          method: "POST",
        });

        const processPayload = (await processResponse.json()) as { error?: string };
        if (!processResponse.ok) {
          throw new Error(processPayload.error || "Receipt processing failed.");
        }

        router.push(`/receipts/${receiptId}/review`);
        router.refresh();
      } catch (submitError) {
        setStage("Ready to add a receipt");
        setError(
          submitError instanceof Error
            ? submitError.message
            : "Something went wrong while adding the receipt.",
        );
      }
    });
  }

  return (
    <div className="grid gap-4">
      <div className="section-card-muted p-4">
        <div className="page-eyebrow">Destination</div>
        <h2 className="mt-2 text-2xl font-semibold tracking-[-0.04em] text-[var(--ink)]">
          {projectName}
        </h2>
        <p className="mt-2 text-sm leading-6 text-[var(--ink-soft)]">
          Upload the receipt now, then we’ll extract the details and route it into the
          right Dropbox folder and petty-cash tracker.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
        <section className="section-card-muted p-4">
          <div className="page-eyebrow">Source</div>
          <div className="mt-3 flex gap-2">
            {([
              { value: "FILE", label: "Upload file" },
              { value: "CAMERA", label: "Take photo" },
            ] as const).map((option) => {
              const active = mode === option.value;

              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setMode(option.value)}
                  className={
                    active
                      ? "inline-flex min-h-11 flex-1 items-center justify-center rounded-full bg-[var(--ink)] px-4 text-xs font-semibold uppercase tracking-[0.14em] text-white"
                      : "inline-flex min-h-11 flex-1 items-center justify-center rounded-full border border-[var(--line-strong)] bg-white px-4 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--ink)]"
                  }
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          <p className="mt-3 text-sm leading-6 text-[var(--ink-soft)]">{acceptedLabel}</p>
        </section>

        <section className="section-card-muted p-4">
          <div className="page-eyebrow">Receipt file</div>
          <label className="mt-3 flex min-h-[180px] cursor-pointer flex-col items-center justify-center rounded-[1rem] border border-dashed border-[var(--line-strong)] bg-white/75 p-6 text-center transition hover:border-[var(--derby-red)]">
            <span className="text-base font-semibold text-[var(--ink)]">
              {file ? file.name : "Choose a receipt image or PDF"}
            </span>
            <span className="mt-2 max-w-sm text-sm leading-6 text-[var(--ink-soft)]">
              Drag a file here or tap to browse. Camera mode can still use this same picker
              while we keep the first web version simple.
            </span>
            <input
              type="file"
              accept="image/*,application/pdf"
              className="hidden"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            />
          </label>
        </section>
      </div>

      <section className="section-card-muted p-4">
        <div className="page-eyebrow">Optional note</div>
        <textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Add context for finance or the project team."
          className="mt-3 min-h-[120px] w-full rounded-[1rem] border border-[var(--line)] bg-white px-4 py-3 text-sm leading-6 text-[var(--ink)] outline-none transition focus:border-[var(--derby-red)]"
        />
      </section>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="text-sm leading-6 text-[var(--ink-soft)]">
          <span className="font-semibold text-[var(--ink)]">Progress:</span> {stage}
        </div>
        <button
          type="button"
          disabled={isPending}
          onClick={handleSubmit}
          className="inline-flex min-h-12 items-center justify-center rounded-full bg-[var(--derby-red)] px-6 text-sm font-semibold uppercase tracking-[0.14em] text-white transition hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isPending ? "Processing..." : "Process receipt"}
        </button>
      </div>

      {error ? (
        <div className="rounded-[1rem] border border-[rgba(232,104,89,0.26)] bg-[rgba(232,104,89,0.08)] px-4 py-3 text-sm text-[var(--ink)]">
          {error}
        </div>
      ) : null}
    </div>
  );
}
