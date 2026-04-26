import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/receipts/auth";

export async function requireWorkspaceUser() {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  return user;
}

export async function requireAdminWorkspaceUser() {
  const user = await requireWorkspaceUser();

  if (user.role !== "ADMIN") {
    redirect("/projects");
  }

  return user;
}
