import Link from "next/link";
import { redirect } from "next/navigation";
import { signOut } from "@/auth";
import { clearDemoSession } from "@/lib/receipts/dev-session";

type WorkspaceUser = {
  id: string;
  email?: string | null;
  name?: string | null;
  role: "ADMIN" | "MEMBER";
  isDemo?: boolean;
};

type WorkspaceShellProps = {
  user: WorkspaceUser;
  activeHref?: string;
  heading: string;
  subheading: string;
  children: React.ReactNode;
};

const navigation = [
  { href: "/projects", label: "Projects", adminOnly: false },
  { href: "/admin/projects", label: "Admin", adminOnly: true },
];

function isActive(activeHref: string | undefined, href: string) {
  if (!activeHref) {
    return false;
  }

  return activeHref === href || activeHref.startsWith(`${href}/`);
}

export function WorkspaceShell({
  user,
  activeHref,
  heading,
  subheading,
  children,
}: WorkspaceShellProps) {
  return (
    <main className="min-h-screen px-4 py-4 sm:px-6 lg:px-8">
      <div className="mx-auto flex min-h-[calc(100vh-2rem)] w-full max-w-[1120px] flex-col gap-4">
        <section className="hero-band px-5 py-5 sm:px-6 sm:py-6">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="max-w-3xl">
              <div className="page-eyebrow !text-white/72">
                {user.role === "ADMIN" ? "Derby Receipts Admin" : "Derby Receipts"}
              </div>
              <h1 className="mt-3 font-[var(--font-display)] text-[clamp(2.2rem,7vw,4.8rem)] font-bold leading-[0.9] tracking-[-0.06em] text-white">
                {heading}
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-white/84 sm:text-base">
                {subheading}
              </p>
            </div>

            <div className="rounded-[1.1rem] border border-white/14 bg-white/10 p-4 backdrop-blur-sm">
              <div className="page-eyebrow !text-white/60">Signed in as</div>
              <div className="mt-2 text-base font-semibold text-white">
                {user.name || user.email || "Derby teammate"}
              </div>
              <div className="mt-1 text-sm text-white/72">
                {user.isDemo
                  ? `${user.role === "ADMIN" ? "Admin" : "Member"} demo access`
                  : user.role === "ADMIN"
                    ? "Admin access enabled"
                    : "Receipt contributor"}
              </div>
              <form
                className="mt-4"
                action={async () => {
                  "use server";
                  await clearDemoSession();

                  if (user.isDemo) {
                    redirect("/login");
                  }

                  await signOut({ redirectTo: "/login" });
                }}
              >
                <button
                  type="submit"
                  className="inline-flex min-h-11 items-center justify-center rounded-full border border-white/22 px-4 text-xs font-semibold uppercase tracking-[0.14em] text-white transition hover:bg-white/10"
                >
                  {user.isDemo ? "Exit demo mode" : "Sign out"}
                </button>
              </form>
            </div>
          </div>
        </section>

        <div className="flex flex-wrap gap-2">
          {navigation
            .filter((item) => !item.adminOnly || user.role === "ADMIN")
            .map((item) => {
              const active = isActive(activeHref, item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={
                    active
                      ? "inline-flex min-h-11 items-center justify-center rounded-full bg-[var(--ink)] px-4 text-xs font-semibold uppercase tracking-[0.14em] text-white shadow-sm"
                      : "inline-flex min-h-11 items-center justify-center rounded-full border border-[var(--line-strong)] bg-white/80 px-4 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--ink)] transition hover:-translate-y-px"
                  }
                >
                  {item.label}
                </Link>
              );
            })}
        </div>

        <section className="section-card flex-1 p-4 sm:p-6">{children}</section>
      </div>
    </main>
  );
}
