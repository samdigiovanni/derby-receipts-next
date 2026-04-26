"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

export function AdminProjectCreateForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [internalCode, setInternalCode] = useState("");
  const [status, setStatus] = useState<"ACTIVE" | "INACTIVE">("ACTIVE");
  const [visibleToUsers, setVisibleToUsers] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit() {
    if (!name.trim()) {
      setError("Project name is required.");
      return;
    }

    setError(null);

    startTransition(async () => {
      try {
        const response = await fetch("/api/admin/projects", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            name: name.trim(),
            internalCode: internalCode.trim() || null,
            status,
            visibleToUsers,
          }),
        });

        const payload = (await response.json()) as {
          error?: string;
          project?: { id: string };
        };

        if (!response.ok || !payload.project?.id) {
          throw new Error(payload.error || "Project could not be created.");
        }

        router.push(`/admin/projects/${payload.project.id}`);
        router.refresh();
      } catch (submitError) {
        setError(
          submitError instanceof Error
            ? submitError.message
            : "Something went wrong while creating the project.",
        );
      }
    });
  }

  return (
    <div className="grid gap-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <label className="grid gap-2">
          <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
            Project name
          </span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="SoFi - Richer Lives"
            className="min-h-12 rounded-[1rem] border border-[var(--line)] bg-white px-4 text-[var(--ink)] outline-none transition focus:border-[var(--derby-red)]"
          />
        </label>

        <label className="grid gap-2">
          <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
            Internal code
          </span>
          <input
            value={internalCode}
            onChange={(event) => setInternalCode(event.target.value)}
            placeholder="SOFI-RL"
            className="min-h-12 rounded-[1rem] border border-[var(--line)] bg-white px-4 text-[var(--ink)] outline-none transition focus:border-[var(--derby-red)]"
          />
        </label>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <label className="grid gap-2">
          <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
            Project status
          </span>
          <select
            value={status}
            onChange={(event) =>
              setStatus(event.target.value === "INACTIVE" ? "INACTIVE" : "ACTIVE")
            }
            className="min-h-12 rounded-[1rem] border border-[var(--line)] bg-white px-4 text-[var(--ink)] outline-none transition focus:border-[var(--derby-red)]"
          >
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </select>
        </label>

        <label className="section-card-muted flex min-h-12 items-center gap-3 px-4 py-3">
          <input
            type="checkbox"
            checked={visibleToUsers}
            onChange={(event) => setVisibleToUsers(event.target.checked)}
            className="h-4 w-4 rounded border-[var(--line-strong)]"
          />
          <span className="text-sm leading-6 text-[var(--ink)]">
            Show this project in the user-facing project picker
          </span>
        </label>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="text-sm leading-6 text-[var(--ink-soft)]">
          Create the project first, then add Dropbox and Google Sheets mappings on the
          next screen.
        </div>
        <button
          type="button"
          onClick={handleSubmit}
          disabled={isPending}
          className="inline-flex min-h-12 items-center justify-center rounded-full bg-[var(--derby-red)] px-6 text-sm font-semibold uppercase tracking-[0.14em] text-white transition hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isPending ? "Creating..." : "Create project"}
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
