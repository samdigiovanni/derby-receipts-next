import Link from "next/link";
import { WorkspaceShell } from "@/components/receipts/workspace-shell";
import { requireAdminWorkspaceUser } from "@/lib/receipts/page-auth";
import { listAdminProjects, serializeAdminProject } from "@/lib/receipts/projects";

type SearchParams = Promise<{
  search?: string;
}>;

function formatDate(value: Date | null) {
  if (!value) {
    return "Never validated";
  }

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(value);
}

export default async function AdminProjectsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const user = await requireAdminWorkspaceUser();
  const params = await searchParams;
  const search = params.search?.trim() || "";
  const projects = (await listAdminProjects({ search })).map(serializeAdminProject);

  return (
    <WorkspaceShell
      user={user}
      activeHref="/admin/projects"
      heading="Project mappings"
      subheading="Manage which Dropbox destination and Google Sheet tracker each Derby project uses before receipts can be saved live."
    >
      <div className="grid gap-4">
        <form className="section-card-muted flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <input
            type="search"
            name="search"
            defaultValue={search}
            placeholder="Search admin projects"
            className="min-h-12 flex-1 rounded-full border border-[var(--line)] bg-white px-4 text-sm text-[var(--ink)] outline-none transition focus:border-[var(--derby-red)]"
          />
          <button
            type="submit"
            className="inline-flex min-h-12 items-center justify-center rounded-full bg-[var(--ink)] px-5 text-sm font-semibold uppercase tracking-[0.14em] text-white"
          >
            Search
          </button>
          <Link
            href="/admin/projects/new"
            className="inline-flex min-h-12 items-center justify-center rounded-full bg-[var(--derby-red)] px-5 text-sm font-semibold uppercase tracking-[0.14em] text-white"
          >
            Add project
          </Link>
        </form>

        <div className="grid gap-3">
          {projects.map((project) => (
            <Link
              key={project.id}
              href={`/admin/projects/${project.id}`}
              className="section-card-muted block p-4 transition hover:-translate-y-px"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="grid gap-2">
                  <div className="text-lg font-semibold tracking-[-0.03em] text-[var(--ink)]">
                    {project.name}
                  </div>
                  <div className="text-sm leading-6 text-[var(--ink-soft)]">
                    {project.isReady
                      ? "Ready for live saves"
                      : "Needs integration setup before end-to-end receipt saves"}
                  </div>
                  <div className="text-sm leading-6 text-[var(--ink-soft)]">
                    Last validation: {formatDate(project.lastValidatedAt)}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <span className="meta-pill">
                    Dropbox {project.dropboxStatus.toLowerCase()}
                  </span>
                  <span className="meta-pill">
                    Sheets {project.googleSheetStatus.toLowerCase()}
                  </span>
                </div>
              </div>
            </Link>
          ))}

          {projects.length === 0 ? (
            <div className="section-card-muted p-5 text-sm leading-6 text-[var(--ink-soft)]">
              No admin projects matched that search.
            </div>
          ) : null}
        </div>
      </div>
    </WorkspaceShell>
  );
}
