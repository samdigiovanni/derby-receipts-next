import { redirect } from "next/navigation";
import { signIn } from "@/auth";
import { getCurrentUser } from "@/lib/receipts/auth";
import { setDemoSessionRole } from "@/lib/receipts/dev-session";

const googleConfigured = Boolean(
  process.env.AUTH_GOOGLE_ID &&
    process.env.AUTH_GOOGLE_SECRET &&
    process.env.AUTH_SECRET,
);

export default async function LoginPage() {
  const user = await getCurrentUser();

  if (user) {
    redirect("/");
  }

  return (
    <div className="min-h-screen bg-transparent px-4 py-4 sm:px-6 lg:px-8">
      <div className="mx-auto flex min-h-[calc(100vh-2rem)] max-w-[1600px] flex-col">
        <section className="hero-band px-6 py-6 sm:px-8 sm:py-7">
          <div className="page-eyebrow !text-white/72">Derby Receipts Access</div>
          <h1 className="mt-3 max-w-5xl font-[var(--font-display)] text-[clamp(3.2rem,8vw,8rem)] font-bold leading-[0.84] tracking-[-0.07em] text-white">
            Sign in to the
            <span className="block text-white/88">receipts workspace.</span>
          </h1>
        </section>

        <div className="grid flex-1 gap-4 pt-4 lg:grid-cols-[1.1fr_0.9fr]">
          <section className="section-card p-6 sm:p-7">
            <div className="page-shell">
              <div className="page-eyebrow">Access Model</div>
              <h2 className="page-title">Google sign-in for Derby team receipts access.</h2>
              <p className="page-subtitle">
                Derby Receipts uses Auth.js with Google OAuth so uploads, confirmations,
                and admin mapping changes can always be tied back to a real team member.
              </p>
            </div>

            <div className="mt-8 flex flex-col gap-4">
              {googleConfigured ? (
                <form
                  action={async () => {
                    "use server";
                    await signIn("google", { redirectTo: "/" });
                  }}
                >
                  <button
                    type="submit"
                    className="inline-flex min-h-12 items-center justify-center rounded-full bg-[var(--ink)] px-6 text-sm font-semibold uppercase tracking-[0.14em] text-white transition hover:-translate-y-px hover:bg-[var(--ink-soft)]"
                  >
                    Continue with Google
                  </button>
                </form>
              ) : (
                <div className="section-card-muted p-4">
                  <div className="data-label">Setup still needed</div>
                  <p className="mt-2 text-sm leading-6 text-[var(--ink-soft)]">
                    Add `AUTH_SECRET`, `AUTH_GOOGLE_ID`, and `AUTH_GOOGLE_SECRET` to your local
                    environment before testing sign-in.
                  </p>
                </div>
              )}

              {process.env.NODE_ENV === "development" ? (
                <div className="section-card-muted p-4">
                  <div className="data-label">Local demo access</div>
                  <p className="mt-2 text-sm leading-6 text-[var(--ink-soft)]">
                    Use a development-only demo session while Google OAuth is still being
                    configured. This keeps testing moving without touching production auth.
                  </p>
                  <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                    <form
                      action={async () => {
                        "use server";
                        await setDemoSessionRole("MEMBER");
                        redirect("/projects");
                      }}
                    >
                      <button
                        type="submit"
                        className="inline-flex min-h-12 items-center justify-center rounded-full border border-[var(--line-strong)] bg-white px-5 text-sm font-semibold uppercase tracking-[0.14em] text-[var(--ink)] transition hover:-translate-y-px"
                      >
                        Continue as member demo
                      </button>
                    </form>
                    <form
                      action={async () => {
                        "use server";
                        await setDemoSessionRole("ADMIN");
                        redirect("/admin/projects");
                      }}
                    >
                      <button
                        type="submit"
                        className="inline-flex min-h-12 items-center justify-center rounded-full bg-[var(--ink)] px-5 text-sm font-semibold uppercase tracking-[0.14em] text-white transition hover:-translate-y-px"
                      >
                        Continue as admin demo
                      </button>
                    </form>
                  </div>
                </div>
              ) : null}

              <div className="section-card-muted p-4">
                <div className="data-label">Google redirect URIs</div>
                <div className="mt-2 space-y-2 text-sm leading-6 text-[var(--ink)]">
                  <p>
                    Development:
                    <br />
                    <span className="font-mono text-[13px]">
                      http://localhost:3000/api/auth/callback/google
                    </span>
                  </p>
                  <p>
                    Production:
                    <br />
                    <span className="font-mono text-[13px]">
                      Add your Vercel domain after first deploy
                    </span>
                  </p>
                </div>
              </div>
            </div>
          </section>

          <section className="section-card p-6 sm:p-7">
            <div className="kicker">Foundation Status</div>
            <h2 className="mt-2 text-2xl font-semibold tracking-[-0.04em] text-[var(--ink)]">
              Auth, receipts APIs, and admin integrations are all here.
            </h2>
            <div className="mt-5 grid gap-3">
              {[
                "Prisma schema includes receipts, sync events, petty cash entries, and provider credentials.",
                "Dropbox and Google Sheets integration routes are separated into admin-managed backend endpoints.",
                "The internal receipts routes are ready to sit behind Google sign-in and admin permissions.",
              ].map((item) => (
                <div key={item} className="section-card-muted flex items-start gap-3 px-4 py-3">
                  <span className="mt-1 h-2.5 w-2.5 rounded-full bg-[var(--derby-red)]" />
                  <span className="text-sm leading-6 text-[var(--ink)]">{item}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
