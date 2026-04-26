import Link from "next/link";
import { requireWorkspaceUser } from "@/lib/receipts/page-auth";
import { listUserVisibleProjects, serializeUserProject } from "@/lib/receipts/projects";
import { WorkspaceShell } from "@/components/receipts/workspace-shell";

type SearchParams = Promise<{
  search?: string;
}>;

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const user = await requireWorkspaceUser();
  const params = await searchParams;
  const search = params.search?.trim() || "";
  const projects = (await listUserVisibleProjects(search)).map(serializeUserProject);

  return (
    <WorkspaceShell
      user={user}
      activeHref="/projects"
      heading="Select a project"
      subheading="Choose the client or production you’re working against, then upload and route the receipt into the right Dropbox folder and petty-cash tracker."
    >
      <div className="grid gap-4">
        <form className="section-card-muted flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <input
            type="search"
            name="search"
            defaultValue={search}
            placeholder="Search projects"
            className="min-h-12 flex-1 rounded-full border border-[var(--line)] bg-white px-4 text-sm text-[var(--ink)] outline-none transition focus:border-[var(--derby-red)]"
          />
          <button
            type="submit"
            className="inline-flex min-h-12 items-center justify-center rounded-full bg-[var(--ink)] px-5 text-sm font-semibold uppercase tracking-[0.14em] text-white"
          >
            Search
          </button>
        </form>

        <div className="grid gap-3">
          {projects.map((project) => (
            <Link
              key={project.id}
              href={`/projects/${project.id}/receipts`}
              className="section-card-muted block p-4 transition hover:-translate-y-px"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-lg font-semibold tracking-[-0.03em] text-[var(--ink)]">
                    {project.name}
                  </div>
                  <div className="mt-2 text-sm leading-6 text-[var(--ink-soft)]">
                    {project.statusSummary}
                  </div>
                </div>

                <span
                  className={
                    project.isReady ? "meta-pill meta-pill-primary" : "meta-pill"
                  }
                >
                  {project.isReady ? "Ready" : "Setup in progress"}
                </span>
              </div>
            </Link>
          ))}

          {projects.length === 0 ? (
            <div className="section-card-muted p-5 text-sm leading-6 text-[var(--ink-soft)]">
              No projects matched that search yet.
            </div>
          ) : null}
        </div>
      </div>
    </WorkspaceShell>
  );
}
