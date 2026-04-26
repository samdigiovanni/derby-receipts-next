import { WorkspaceShell } from "@/components/receipts/workspace-shell";
import { ReviewReceiptForm } from "@/components/receipts/review-receipt-form";
import { requireWorkspaceUser } from "@/lib/receipts/page-auth";
import { assertReceiptAccess, serializeReceipt } from "@/lib/receipts/receipts";

type Params = Promise<{
  receiptId: string;
}>;

export default async function ReviewReceiptPage({
  params,
}: {
  params: Params;
}) {
  const user = await requireWorkspaceUser();
  const { receiptId } = await params;
  const receipt = serializeReceipt(await assertReceiptAccess(receiptId, user));

  return (
    <WorkspaceShell
      user={user}
      activeHref="/projects"
      heading="Review + confirm"
      subheading="This is the last check before the app saves the receipt into Dropbox and appends the petty-cash line item."
    >
      <ReviewReceiptForm
        receipt={receipt}
        backHref={`/projects/${receipt.projectId}/receipts`}
      />
    </WorkspaceShell>
  );
}
