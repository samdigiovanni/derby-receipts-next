import { redirect } from "next/navigation";
import { UploadReceiptForm } from "@/components/receipts/upload-receipt-form";
import { WorkspaceShell } from "@/components/receipts/workspace-shell";
import { requireWorkspaceUser } from "@/lib/receipts/page-auth";
import { getAccessibleProjectForUser } from "@/lib/receipts/receipts";

type SearchParams = Promise<{
  projectId?: string;
}>;

export default async function NewReceiptPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const user = await requireWorkspaceUser();
  const params = await searchParams;
  const projectId = params.projectId;

  if (!projectId) {
    redirect("/projects");
  }

  const project = await getAccessibleProjectForUser(projectId, user);

  return (
    <WorkspaceShell
      user={user}
      activeHref="/projects"
      heading="Add receipt"
      subheading="Start the receipt workflow here, then we’ll process the file and hand you a clean review step before final save."
    >
      <UploadReceiptForm projectId={project.id} projectName={project.name} />
    </WorkspaceShell>
  );
}
