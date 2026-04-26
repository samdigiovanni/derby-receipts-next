import Link from "next/link";
import { WorkspaceShell } from "@/components/receipts/workspace-shell";
import { AdminProjectCreateForm } from "@/components/receipts/admin-project-create-form";
import { requireAdminWorkspaceUser } from "@/lib/receipts/page-auth";

export default async function AdminProjectNewPage() {
  const user = await requireAdminWorkspaceUser();

  return (
    <WorkspaceShell
      user={user}
      activeHref="/admin/projects"
      heading="Add new project"
      subheading="Create the project record first, then wire its Dropbox destination and Google Sheets tracker on the detail screen."
    >
      <div className="grid gap-4">
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/projects"
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-[var(--line-strong)] bg-white px-4 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--ink)]"
          >
            Back to mappings
          </Link>
        </div>

        <section className="section-card-muted p-4">
          <div className="page-eyebrow">Project setup</div>
          <h2 className="mt-2 text-2xl font-semibold tracking-[-0.04em] text-[var(--ink)]">
            Start a new Derby Receipts mapping
          </h2>
          <p className="mt-2 text-sm leading-6 text-[var(--ink-soft)]">
            This first step only defines the project itself. Dropbox credentials, folder
            mapping, and Google Sheets mapping come next.
          </p>

          <div className="mt-6">
            <AdminProjectCreateForm />
          </div>
        </section>
      </div>
    </WorkspaceShell>
  );
}
