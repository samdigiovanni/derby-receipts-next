import Link from "next/link";
import { ReceiptStatus } from "@prisma/client";
import { DeleteReceiptButton } from "@/components/receipts/delete-receipt-button";
import { WorkspaceShell } from "@/components/receipts/workspace-shell";
import {
  canEditReceipt,
  getAccessibleProjectForUser,
  listReceiptsForProject,
  serializeReceipt,
} from "@/lib/receipts/receipts";
import { requireWorkspaceUser } from "@/lib/receipts/page-auth";

const statusLabels: Record<ReceiptStatus, string> = {
  DRAFT: "Draft",
  UPLOADED: "Uploaded",
  PROCESSING: "Processing",
  READY_FOR_REVIEW: "Ready for review",
  SAVING: "Saving",
  SAVED_TO_DROPBOX: "Saved to Dropbox",
  SAVED_TO_DROPBOX_AND_SHEET: "Saved",
  SYNC_FAILED: "Needs attention",
};

type Params = Promise<{
  projectId: string;
}>;

function formatDate(value: string | null) {
  if (!value) {
    return "No date yet";
  }

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(value));
}

function formatTimestamp(value: string | null) {
  if (!value) {
    return null;
  }

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

export default async function ProjectReceiptsPage({
  params,
}: {
  params: Params;
}) {
  const user = await requireWorkspaceUser();
  const { projectId } = await params;
  const project = await getAccessibleProjectForUser(projectId, user);
  const receipts = (await listReceiptsForProject({ projectId, user })).map(serializeReceipt);

  return (
    <WorkspaceShell
      user={user}
      activeHref="/projects"
      heading={project.name}
      subheading="Review receipts already tied to this project, or add a new one for Dropbox routing and petty-cash sync."
    >
      <div className="grid gap-4">
        <div className="section-card-muted flex flex-col gap-4 p-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="grid gap-2">
            <div className="page-eyebrow">Project status</div>
            <div className="text-sm leading-6 text-[var(--ink-soft)]">
              {project.integration?.isReady
                ? "This project is ready to save receipts end to end."
                : "Admin setup is still needed before final save can complete."}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              href={`/receipts/new?projectId=${project.id}`}
              className="inline-flex min-h-12 items-center justify-center rounded-full bg-[var(--derby-red)] px-5 text-sm font-semibold uppercase tracking-[0.14em] text-white"
            >
              Add receipt
            </Link>
            {user.role === "ADMIN" ? (
              <Link
                href={`/admin/projects/${project.id}`}
                className="inline-flex min-h-12 items-center justify-center rounded-full border border-[var(--line-strong)] bg-white px-5 text-sm font-semibold uppercase tracking-[0.14em] text-[var(--ink)]"
              >
                Admin setup
              </Link>
            ) : null}
          </div>
        </div>

        <div className="grid gap-3">
          {receipts.map((receipt) => (
            <div
              key={receipt.id}
              className="section-card-muted block p-4 transition hover:-translate-y-px"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="grid gap-2">
                  <div className="text-lg font-semibold tracking-[-0.03em] text-[var(--ink)]">
                    {receipt.vendor || receipt.originalFilename || "New receipt"}
                  </div>
                  <div className="text-sm leading-6 text-[var(--ink-soft)]">
                    {formatDate(receipt.receiptDate)} ·{" "}
                    {receipt.amount ? `${receipt.currency || "USD"} ${receipt.amount}` : "Amount pending"}
                  </div>
                  <div className="text-sm leading-6 text-[var(--ink-soft)]">
                    {receipt.finalFilename || "Filename will be prepared during processing."}
                  </div>
                  {receipt.savedAt ? (
                    <div className="text-sm leading-6 text-[var(--ink-soft)]">
                      Saved {formatTimestamp(receipt.savedAt)}
                      {receipt.sheetRowReference
                        ? ` · ${receipt.sheetRowReference}`
                        : ""}
                    </div>
                  ) : null}
                </div>

                <div className="flex flex-wrap gap-2">
                  <span className="meta-pill">{statusLabels[receipt.status]}</span>
                  {receipt.dropboxStatus === "SUCCESS" ? (
                    <span className="meta-pill">Dropbox saved</span>
                  ) : null}
                  {receipt.sheetStatus === "SUCCESS" ? (
                    <span className="meta-pill meta-pill-primary">
                      {receipt.sheetRowReference
                        ? `Tracker synced · ${receipt.sheetRowReference}`
                        : "Tracker synced"}
                    </span>
                  ) : null}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <Link
                  href={`/receipts/${receipt.id}/review`}
                  className="inline-flex min-h-12 items-center justify-center rounded-full bg-[var(--derby-red)] px-5 text-sm font-semibold uppercase tracking-[0.14em] text-white"
                >
                  {canEditReceipt(receipt) ? "Review / edit" : "View receipt"}
                </Link>
                {receipt.capabilities.canDelete ? (
                  <DeleteReceiptButton
                    receiptId={receipt.id}
                    redirectHref={`/projects/${project.id}/receipts`}
                  />
                ) : null}
              </div>
            </div>
          ))}

          {receipts.length === 0 ? (
            <div className="section-card-muted p-5 text-sm leading-6 text-[var(--ink-soft)]">
              No receipts have been started for this project yet.
            </div>
          ) : null}
        </div>
      </div>
    </WorkspaceShell>
  );
}
