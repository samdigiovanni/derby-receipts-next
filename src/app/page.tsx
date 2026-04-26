import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/receipts/auth";

export default async function Home() {
  const user = await getCurrentUser();

  if (user) {
    redirect("/projects");
  }

  return (
    <main className="min-h-screen px-4 py-4 sm:px-6 lg:px-8">
      <div className="mx-auto flex min-h-[calc(100vh-2rem)] max-w-5xl flex-col gap-4">
        <section className="hero-band px-6 py-6 sm:px-8 sm:py-7">
          <div className="page-eyebrow !text-white/72">Derby Receipts</div>
          <h1 className="mt-3 max-w-4xl font-[var(--font-display)] text-[clamp(2.8rem,8vw,6rem)] font-bold leading-[0.9] tracking-[-0.06em] text-white">
            Receipts upload, project routing, and petty-cash sync.
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-6 text-white/84 sm:text-base">
            This extracted app holds the Derby Receipts backend and auth foundation,
            separated from the broader Derby Hub CRM workspace.
          </p>
        </section>

        <section className="section-card p-6 sm:p-7">
          <div className="page-shell">
            <div className="page-eyebrow">Current State</div>
            <h2 className="page-title">
              Foundation moved into its own app.
            </h2>
            <p className="page-subtitle">
              The receipts API, admin integration routes, Prisma schema, and Auth.js wiring
              now live in this standalone project. The next layer is the user and admin
              workspace that sits on top of those routes.
            </p>
          </div>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/login"
              className="inline-flex min-h-12 items-center justify-center rounded-full bg-[var(--ink)] px-6 text-sm font-semibold uppercase tracking-[0.14em] text-white transition hover:-translate-y-px hover:bg-[var(--ink-soft)]"
            >
              Sign in
            </Link>
            <a
              href="/api/projects"
              className="inline-flex min-h-12 items-center justify-center rounded-full border border-[var(--line-strong)] bg-white px-6 text-sm font-semibold uppercase tracking-[0.14em] text-[var(--ink)] transition hover:-translate-y-px"
            >
              Inspect API
            </a>
          </div>
        </section>
      </div>
    </main>
  );
}
