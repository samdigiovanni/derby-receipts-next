import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/receipts/auth";

export default async function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  return children;
}
