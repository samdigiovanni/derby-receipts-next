import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getDemoSessionUser, type SessionUser } from "@/lib/receipts/dev-session";

export class ReceiptsApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ReceiptsApiError";
    this.status = status;
  }
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const session = await auth();

  if (session?.user?.id) {
    return {
      id: session.user.id,
      email: session.user.email,
      name: session.user.name,
      role: session.user.role,
      isDemo: false,
    };
  }

  return getDemoSessionUser();
}

export async function requireSessionUser(): Promise<SessionUser> {
  const user = await getCurrentUser();

  if (!user) {
    throw new ReceiptsApiError(401, "Unauthorized");
  }

  return user;
}

export async function requireAdminUser(): Promise<SessionUser> {
  const user = await requireSessionUser();

  if (user.role !== "ADMIN") {
    throw new ReceiptsApiError(403, "Admin access required");
  }

  return user;
}

export function toErrorResponse(error: unknown) {
  if (error instanceof ReceiptsApiError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }

  console.error(error);
  return NextResponse.json({ error: "Internal server error" }, { status: 500 });
}
