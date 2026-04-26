import Link from "next/link";
import { notFound } from "next/navigation";
import { IntegrationProvider } from "@prisma/client";
import { AdminProjectConfig } from "@/components/receipts/admin-project-config";
import { WorkspaceShell } from "@/components/receipts/workspace-shell";
import {
  getIntegrationCredentialRecord,
  serializeIntegrationCredential,
} from "@/lib/receipts/admin-integrations";
import { requireAdminWorkspaceUser } from "@/lib/receipts/page-auth";
import {
  getAdminProjectById,
  serializeAdminProjectDetail,
} from "@/lib/receipts/projects";

type Params = Promise<{
  projectId: string;
}>;

export default async function AdminProjectDetailPage({
  params,
}: {
  params: Params;
}) {
  const user = await requireAdminWorkspaceUser();
  const { projectId } = await params;
  const projectRecord = await getAdminProjectById(projectId);
  const [dropboxConnectionRecord, googleSheetsConnectionRecord] = await Promise.all([
    getIntegrationCredentialRecord(IntegrationProvider.DROPBOX),
    getIntegrationCredentialRecord(IntegrationProvider.GOOGLE_SHEETS),
  ]);

  if (!projectRecord) {
    notFound();
  }

  const project = serializeAdminProjectDetail(projectRecord);
  const dropboxConnection = serializeIntegrationCredential(
    IntegrationProvider.DROPBOX,
    dropboxConnectionRecord,
  );
  const googleSheetsConnection = serializeIntegrationCredential(
    IntegrationProvider.GOOGLE_SHEETS,
    googleSheetsConnectionRecord,
  );

  return (
    <WorkspaceShell
      user={user}
      activeHref="/admin/projects"
      heading={project.name}
      subheading="This view shows the project mapping state that powers final Dropbox saves and petty-cash tracker updates."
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
          <div className="page-eyebrow">Project configuration</div>
          <h2 className="mt-2 text-2xl font-semibold tracking-[-0.04em] text-[var(--ink)]">
            Configure credentials, mappings, and validation
          </h2>
          <p className="mt-2 text-sm leading-6 text-[var(--ink-soft)]">
            This is the operational layer behind the receipts workflow. Save the shared
            provider credentials, map the project destinations, and test each piece
            before handing the project to the broader team.
          </p>

          <div className="mt-6">
            <AdminProjectConfig
              project={project}
              dropboxConnection={dropboxConnection}
              googleSheetsConnection={googleSheetsConnection}
            />
          </div>
        </section>
      </div>
    </WorkspaceShell>
  );
}
