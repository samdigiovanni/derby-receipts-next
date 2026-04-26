import { cookies } from "next/headers";
import { UserRole } from "@prisma/client";
import { db } from "@/lib/db";

export const DEMO_ROLE_COOKIE = "derby_receipts_demo_role";

export type SessionUser = {
  id: string;
  email?: string | null;
  name?: string | null;
  role: "ADMIN" | "MEMBER";
  isDemo?: boolean;
};

function parseDemoRole(value: string | undefined) {
  if (value === UserRole.ADMIN || value === UserRole.MEMBER) {
    return value;
  }

  return null;
}

export async function getDemoSessionUser(): Promise<SessionUser | null> {
  if (process.env.NODE_ENV !== "development") {
    return null;
  }

  const cookieStore = await cookies();
  const role = parseDemoRole(cookieStore.get(DEMO_ROLE_COOKIE)?.value);

  if (!role) {
    return null;
  }

  const email =
    role === UserRole.ADMIN ? "demo-admin@derby.local" : "demo-member@derby.local";
  const name = role === UserRole.ADMIN ? "Derby Admin Demo" : "Derby Member Demo";

  const user = await db.user.upsert({
    where: { email },
    create: {
      email,
      name,
      role,
      lastLoginAt: new Date(),
    },
    update: {
      name,
      role,
      lastLoginAt: new Date(),
    },
  });

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    isDemo: true,
  };
}

export async function setDemoSessionRole(role: "ADMIN" | "MEMBER") {
  const cookieStore = await cookies();
  cookieStore.set(DEMO_ROLE_COOKIE, role, {
    httpOnly: true,
    sameSite: "lax",
    secure: false,
    path: "/",
  });
}

export async function clearDemoSession() {
  const cookieStore = await cookies();
  cookieStore.delete(DEMO_ROLE_COOKIE);
}
