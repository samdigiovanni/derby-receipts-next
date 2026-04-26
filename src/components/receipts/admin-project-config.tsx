"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

type ConnectionRecord = {
  provider: "DROPBOX" | "GOOGLE_SHEETS";
  label: string | null;
  accountIdentifier: string | null;
  isConfigured: boolean;
  hasAccessToken: boolean;
  hasRefreshToken: boolean;
  hasClientSecret: boolean;
  clientId: string | null;
  config: Record<string, unknown>;
  lastValidatedAt: string | Date | null;
  lastValidationStatus: string;
  lastErrorMessage: string | null;
  updatedAt: string | Date | null;
};

type ProjectDetail = {
  id: string;
  name: string;
  internalCode: string | null;
  status: "ACTIVE" | "INACTIVE";
  visibleToUsers: boolean;
  integration: {
    dropboxAccountId: string | null;
    dropboxNamespaceId: string | null;
    dropboxFolderPath: string | null;
    dropboxFolderDisplayName: string | null;
    googleAccountId: string | null;
    googleSpreadsheetId: string | null;
    googleSpreadsheetName: string | null;
    googleSheetTab: string | null;
    googleAppendRange: string | null;
    isReady: boolean;
    lastValidatedAt: string | Date | null;
    lastValidationStatus: string;
    lastErrorMessage: string | null;
  } | null;
};

type AdminProjectConfigProps = {
  project: ProjectDetail;
  dropboxConnection: ConnectionRecord;
  googleSheetsConnection: ConnectionRecord;
};

function asInputString(value: string | null | undefined) {
  return value ?? "";
}

function formatValidationLabel(status: string | null | undefined) {
  return status ? status.toLowerCase().replace(/_/g, " ") : "unknown";
}

function StatusPill({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: "neutral" | "healthy" | "error";
}) {
  const className =
    tone === "healthy"
      ? "meta-pill meta-pill-primary"
      : tone === "error"
        ? "inline-flex min-h-[1.75rem] items-center justify-center rounded-full border border-[rgba(232,104,89,0.3)] bg-[rgba(232,104,89,0.08)] px-3 text-[0.62rem] font-bold uppercase tracking-[0.1em] text-[var(--ink)]"
        : "meta-pill";

  return <span className={className}>{children}</span>;
}

export function AdminProjectConfig({
  project,
  dropboxConnection,
  googleSheetsConnection,
}: AdminProjectConfigProps) {
  const router = useRouter();
  const [projectName, setProjectName] = useState(project.name);
  const [internalCode, setInternalCode] = useState(asInputString(project.internalCode));
  const [projectStatus, setProjectStatus] = useState<"ACTIVE" | "INACTIVE">(project.status);
  const [visibleToUsers, setVisibleToUsers] = useState(project.visibleToUsers);

  const [dropboxLabel, setDropboxLabel] = useState(asInputString(dropboxConnection.label));
  const [dropboxAccountIdentifier, setDropboxAccountIdentifier] = useState(
    asInputString(dropboxConnection.accountIdentifier),
  );
  const [dropboxAccessToken, setDropboxAccessToken] = useState("");
  const [dropboxRefreshToken, setDropboxRefreshToken] = useState("");
  const [dropboxAppKey, setDropboxAppKey] = useState(asInputString(dropboxConnection.clientId));
  const [dropboxAppSecret, setDropboxAppSecret] = useState("");
  const [dropboxPathRoot, setDropboxPathRoot] = useState(
    typeof dropboxConnection.config.pathRoot === "string"
      ? dropboxConnection.config.pathRoot
      : "",
  );
  const [dropboxSelectAdmin, setDropboxSelectAdmin] = useState(
    typeof dropboxConnection.config.selectAdmin === "string"
      ? dropboxConnection.config.selectAdmin
      : "",
  );

  const [dropboxAccountId, setDropboxAccountId] = useState(
    asInputString(project.integration?.dropboxAccountId),
  );
  const [dropboxNamespaceId, setDropboxNamespaceId] = useState(
    asInputString(project.integration?.dropboxNamespaceId),
  );
  const [dropboxFolderPath, setDropboxFolderPath] = useState(
    asInputString(project.integration?.dropboxFolderPath),
  );
  const [dropboxFolderDisplayName, setDropboxFolderDisplayName] = useState(
    asInputString(project.integration?.dropboxFolderDisplayName),
  );

  const [googleLabel, setGoogleLabel] = useState(asInputString(googleSheetsConnection.label));
  const [googleAccountIdentifier, setGoogleAccountIdentifier] = useState(
    asInputString(googleSheetsConnection.accountIdentifier),
  );
  const [googleAccessToken, setGoogleAccessToken] = useState("");
  const [googleRefreshToken, setGoogleRefreshToken] = useState("");
  const [googleClientId, setGoogleClientId] = useState(asInputString(googleSheetsConnection.clientId));
  const [googleClientSecret, setGoogleClientSecret] = useState("");

  const [googleAccountId, setGoogleAccountId] = useState(
    asInputString(project.integration?.googleAccountId),
  );
  const [googleSpreadsheetId, setGoogleSpreadsheetId] = useState(
    asInputString(project.integration?.googleSpreadsheetId),
  );
  const [googleSpreadsheetName, setGoogleSpreadsheetName] = useState(
    asInputString(project.integration?.googleSpreadsheetName),
  );
  const [googleSheetTab, setGoogleSheetTab] = useState(
    asInputString(project.integration?.googleSheetTab),
  );
  const [googleAppendRange, setGoogleAppendRange] = useState(
    asInputString(project.integration?.googleAppendRange),
  );

  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const readinessTone = useMemo<"neutral" | "healthy" | "error">(() => {
    if (project.integration?.isReady) {
      return "healthy";
    }

    if (project.integration?.lastErrorMessage) {
      return "error";
    }

    return "neutral";
  }, [project.integration]);

  function handleAction(action: () => Promise<string>) {
    setError(null);
    setFeedback(null);

    startTransition(async () => {
      try {
        const message = await action();
        setFeedback(message);
        router.refresh();
      } catch (actionError) {
        setError(
          actionError instanceof Error
            ? actionError.message
            : "Something went wrong while saving this admin setting.",
        );
      }
    });
  }

  async function requestJson(url: string, init?: RequestInit) {
    const response = await fetch(url, init);
    const payload = (await response.json()) as Record<string, unknown>;

    if (!response.ok) {
      throw new Error(
        typeof payload.error === "string" ? payload.error : "Request failed.",
      );
    }

    return payload;
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-2">
        <StatusPill tone={readinessTone}>
          {project.integration?.isReady ? "Ready for live saves" : "Admin setup in progress"}
        </StatusPill>
        <StatusPill>{formatValidationLabel(project.integration?.lastValidationStatus)}</StatusPill>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="section-card-muted p-4">
          <div className="page-eyebrow">Project settings</div>
          <div className="mt-4 grid gap-4">
            <label className="grid gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                Project name
              </span>
              <input
                value={projectName}
                onChange={(event) => setProjectName(event.target.value)}
                className="min-h-12 rounded-[1rem] border border-[var(--line)] bg-white px-4 text-[var(--ink)] outline-none transition focus:border-[var(--derby-red)]"
              />
            </label>

            <label className="grid gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                Internal code
              </span>
              <input
                value={internalCode}
                onChange={(event) => setInternalCode(event.target.value)}
                className="min-h-12 rounded-[1rem] border border-[var(--line)] bg-white px-4 text-[var(--ink)] outline-none transition focus:border-[var(--derby-red)]"
              />
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-2">
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                  Status
                </span>
                <select
                  value={projectStatus}
                  onChange={(event) =>
                    setProjectStatus(
                      event.target.value === "INACTIVE" ? "INACTIVE" : "ACTIVE",
                    )
                  }
                  className="min-h-12 rounded-[1rem] border border-[var(--line)] bg-white px-4 text-[var(--ink)] outline-none transition focus:border-[var(--derby-red)]"
                >
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                </select>
              </label>

              <label className="section-card flex min-h-12 items-center gap-3 rounded-[1rem] px-4 py-3">
                <input
                  type="checkbox"
                  checked={visibleToUsers}
                  onChange={(event) => setVisibleToUsers(event.target.checked)}
                  className="h-4 w-4 rounded border-[var(--line-strong)]"
                />
                <span className="text-sm leading-6 text-[var(--ink)]">Visible to users</span>
              </label>
            </div>

            <button
              type="button"
              disabled={isPending}
              onClick={() =>
                handleAction(async () => {
                  await requestJson(`/api/admin/projects/${project.id}`, {
                    method: "PATCH",
                    headers: {
                      "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                      name: projectName.trim(),
                      internalCode: internalCode.trim() || null,
                      status: projectStatus,
                      visibleToUsers,
                    }),
                  });

                  return "Project settings saved.";
                })
              }
              className="inline-flex min-h-12 items-center justify-center rounded-full bg-[var(--ink)] px-5 text-sm font-semibold uppercase tracking-[0.14em] text-white transition hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-60"
            >
              Save project settings
            </button>
          </div>
        </section>

        <section className="section-card-muted p-4">
          <div className="page-eyebrow">Dropbox credential</div>
          <div className="mt-2 text-sm leading-6 text-[var(--ink-soft)]">
            Store the shared Dropbox access details once, then map this project to the
            correct destination folder below.
          </div>
          <div className="mt-4 grid gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-2">
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                  Label
                </span>
                <input
                  value={dropboxLabel}
                  onChange={(event) => setDropboxLabel(event.target.value)}
                  className="min-h-12 rounded-[1rem] border border-[var(--line)] bg-white px-4 text-[var(--ink)] outline-none transition focus:border-[var(--derby-red)]"
                />
              </label>
              <label className="grid gap-2">
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                  Account identifier
                </span>
                <input
                  value={dropboxAccountIdentifier}
                  onChange={(event) => setDropboxAccountIdentifier(event.target.value)}
                  className="min-h-12 rounded-[1rem] border border-[var(--line)] bg-white px-4 text-[var(--ink)] outline-none transition focus:border-[var(--derby-red)]"
                />
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-2">
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                  Access token
                </span>
                <input
                  type="password"
                  value={dropboxAccessToken}
                  onChange={(event) => setDropboxAccessToken(event.target.value)}
                  placeholder={
                    dropboxConnection.hasAccessToken ? "Stored already" : "Paste new token"
                  }
                  className="min-h-12 rounded-[1rem] border border-[var(--line)] bg-white px-4 text-[var(--ink)] outline-none transition focus:border-[var(--derby-red)]"
                />
              </label>
              <label className="grid gap-2">
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                  Refresh token
                </span>
                <input
                  type="password"
                  value={dropboxRefreshToken}
                  onChange={(event) => setDropboxRefreshToken(event.target.value)}
                  placeholder={
                    dropboxConnection.hasRefreshToken
                      ? "Stored already"
                      : "Optional if using refresh flow"
                  }
                  className="min-h-12 rounded-[1rem] border border-[var(--line)] bg-white px-4 text-[var(--ink)] outline-none transition focus:border-[var(--derby-red)]"
                />
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-2">
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                  App key
                </span>
                <input
                  value={dropboxAppKey}
                  onChange={(event) => setDropboxAppKey(event.target.value)}
                  className="min-h-12 rounded-[1rem] border border-[var(--line)] bg-white px-4 text-[var(--ink)] outline-none transition focus:border-[var(--derby-red)]"
                />
              </label>
              <label className="grid gap-2">
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                  App secret
                </span>
                <input
                  type="password"
                  value={dropboxAppSecret}
                  onChange={(event) => setDropboxAppSecret(event.target.value)}
                  placeholder={
                    dropboxConnection.hasClientSecret ? "Stored already" : "Paste new secret"
                  }
                  className="min-h-12 rounded-[1rem] border border-[var(--line)] bg-white px-4 text-[var(--ink)] outline-none transition focus:border-[var(--derby-red)]"
                />
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-2">
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                  Path root
                </span>
                <input
                  value={dropboxPathRoot}
                  onChange={(event) => setDropboxPathRoot(event.target.value)}
                  placeholder="Optional team-space path root"
                  className="min-h-12 rounded-[1rem] border border-[var(--line)] bg-white px-4 text-[var(--ink)] outline-none transition focus:border-[var(--derby-red)]"
                />
              </label>
              <label className="grid gap-2">
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                  Select admin
                </span>
                <input
                  value={dropboxSelectAdmin}
                  onChange={(event) => setDropboxSelectAdmin(event.target.value)}
                  placeholder="Optional Dropbox select-admin value"
                  className="min-h-12 rounded-[1rem] border border-[var(--line)] bg-white px-4 text-[var(--ink)] outline-none transition focus:border-[var(--derby-red)]"
                />
              </label>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={isPending}
                onClick={() =>
                  handleAction(async () => {
                    await requestJson("/api/admin/integrations/dropbox", {
                      method: "PATCH",
                      headers: {
                        "Content-Type": "application/json",
                      },
                      body: JSON.stringify({
                        label: dropboxLabel.trim() || null,
                        accountIdentifier: dropboxAccountIdentifier.trim() || null,
                        accessToken: dropboxAccessToken.trim() || undefined,
                        refreshToken: dropboxRefreshToken.trim() || undefined,
                        appKey: dropboxAppKey.trim() || null,
                        appSecret: dropboxAppSecret.trim() || undefined,
                        pathRoot: dropboxPathRoot.trim() || null,
                        selectAdmin: dropboxSelectAdmin.trim() || null,
                      }),
                    });

                    return "Dropbox credential saved.";
                  })
                }
                className="inline-flex min-h-11 items-center justify-center rounded-full bg-[var(--ink)] px-5 text-xs font-semibold uppercase tracking-[0.14em] text-white disabled:cursor-not-allowed disabled:opacity-60"
              >
                Save Dropbox credential
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={() =>
                  handleAction(async () => {
                    await requestJson("/api/admin/integrations/dropbox/test", {
                      method: "POST",
                    });
                    return "Dropbox credential test passed.";
                  })
                }
                className="inline-flex min-h-11 items-center justify-center rounded-full border border-[var(--line-strong)] bg-white px-5 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--ink)] disabled:cursor-not-allowed disabled:opacity-60"
              >
                Test Dropbox credential
              </button>
            </div>
          </div>
        </section>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="section-card-muted p-4">
          <div className="page-eyebrow">Dropbox mapping</div>
          <div className="mt-2 text-sm leading-6 text-[var(--ink-soft)]">
            Set the destination folder this project should write into once a receipt is
            confirmed.
          </div>
          <div className="mt-4 grid gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-2">
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                  Project Dropbox account ID
                </span>
                <input
                  value={dropboxAccountId}
                  onChange={(event) => setDropboxAccountId(event.target.value)}
                  className="min-h-12 rounded-[1rem] border border-[var(--line)] bg-white px-4 text-[var(--ink)] outline-none transition focus:border-[var(--derby-red)]"
                />
              </label>
              <label className="grid gap-2">
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                  Namespace ID
                </span>
                <input
                  value={dropboxNamespaceId}
                  onChange={(event) => setDropboxNamespaceId(event.target.value)}
                  className="min-h-12 rounded-[1rem] border border-[var(--line)] bg-white px-4 text-[var(--ink)] outline-none transition focus:border-[var(--derby-red)]"
                />
              </label>
            </div>

            <label className="grid gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                Folder path
              </span>
              <input
                value={dropboxFolderPath}
                onChange={(event) => setDropboxFolderPath(event.target.value)}
                placeholder="Team / Finance / SoFi / Petty Cash"
                className="min-h-12 rounded-[1rem] border border-[var(--line)] bg-white px-4 text-[var(--ink)] outline-none transition focus:border-[var(--derby-red)]"
              />
            </label>

            <label className="grid gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                Folder display name
              </span>
              <input
                value={dropboxFolderDisplayName}
                onChange={(event) => setDropboxFolderDisplayName(event.target.value)}
                className="min-h-12 rounded-[1rem] border border-[var(--line)] bg-white px-4 text-[var(--ink)] outline-none transition focus:border-[var(--derby-red)]"
              />
            </label>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={isPending}
                onClick={() =>
                  handleAction(async () => {
                    await requestJson(`/api/admin/projects/${project.id}/dropbox`, {
                      method: "PATCH",
                      headers: {
                        "Content-Type": "application/json",
                      },
                      body: JSON.stringify({
                        dropboxAccountId: dropboxAccountId.trim() || null,
                        dropboxNamespaceId: dropboxNamespaceId.trim() || null,
                        dropboxFolderPath: dropboxFolderPath.trim() || null,
                        dropboxFolderDisplayName: dropboxFolderDisplayName.trim() || null,
                      }),
                    });

                    return "Dropbox mapping saved.";
                  })
                }
                className="inline-flex min-h-11 items-center justify-center rounded-full bg-[var(--ink)] px-5 text-xs font-semibold uppercase tracking-[0.14em] text-white disabled:cursor-not-allowed disabled:opacity-60"
              >
                Save Dropbox mapping
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={() =>
                  handleAction(async () => {
                    await requestJson(`/api/admin/projects/${project.id}/dropbox/test`, {
                      method: "POST",
                    });

                    return "Dropbox mapping test passed.";
                  })
                }
                className="inline-flex min-h-11 items-center justify-center rounded-full border border-[var(--line-strong)] bg-white px-5 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--ink)] disabled:cursor-not-allowed disabled:opacity-60"
              >
                Test Dropbox mapping
              </button>
            </div>
          </div>
        </section>

        <section className="section-card-muted p-4">
          <div className="page-eyebrow">Google Sheets credential</div>
          <div className="mt-2 text-sm leading-6 text-[var(--ink-soft)]">
            Store the shared Google Sheets credential, then point this project to the
            correct petty-cash tracker below.
          </div>
          <div className="mt-4 grid gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-2">
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                  Label
                </span>
                <input
                  value={googleLabel}
                  onChange={(event) => setGoogleLabel(event.target.value)}
                  className="min-h-12 rounded-[1rem] border border-[var(--line)] bg-white px-4 text-[var(--ink)] outline-none transition focus:border-[var(--derby-red)]"
                />
              </label>
              <label className="grid gap-2">
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                  Account identifier
                </span>
                <input
                  value={googleAccountIdentifier}
                  onChange={(event) => setGoogleAccountIdentifier(event.target.value)}
                  className="min-h-12 rounded-[1rem] border border-[var(--line)] bg-white px-4 text-[var(--ink)] outline-none transition focus:border-[var(--derby-red)]"
                />
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-2">
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                  Access token
                </span>
                <input
                  type="password"
                  value={googleAccessToken}
                  onChange={(event) => setGoogleAccessToken(event.target.value)}
                  placeholder={
                    googleSheetsConnection.hasAccessToken ? "Stored already" : "Paste new token"
                  }
                  className="min-h-12 rounded-[1rem] border border-[var(--line)] bg-white px-4 text-[var(--ink)] outline-none transition focus:border-[var(--derby-red)]"
                />
              </label>
              <label className="grid gap-2">
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                  Refresh token
                </span>
                <input
                  type="password"
                  value={googleRefreshToken}
                  onChange={(event) => setGoogleRefreshToken(event.target.value)}
                  placeholder={
                    googleSheetsConnection.hasRefreshToken
                      ? "Stored already"
                      : "Optional if using refresh flow"
                  }
                  className="min-h-12 rounded-[1rem] border border-[var(--line)] bg-white px-4 text-[var(--ink)] outline-none transition focus:border-[var(--derby-red)]"
                />
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-2">
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                  Client ID
                </span>
                <input
                  value={googleClientId}
                  onChange={(event) => setGoogleClientId(event.target.value)}
                  className="min-h-12 rounded-[1rem] border border-[var(--line)] bg-white px-4 text-[var(--ink)] outline-none transition focus:border-[var(--derby-red)]"
                />
              </label>
              <label className="grid gap-2">
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                  Client secret
                </span>
                <input
                  type="password"
                  value={googleClientSecret}
                  onChange={(event) => setGoogleClientSecret(event.target.value)}
                  placeholder={
                    googleSheetsConnection.hasClientSecret
                      ? "Stored already"
                      : "Paste new secret"
                  }
                  className="min-h-12 rounded-[1rem] border border-[var(--line)] bg-white px-4 text-[var(--ink)] outline-none transition focus:border-[var(--derby-red)]"
                />
              </label>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={isPending}
                onClick={() =>
                  handleAction(async () => {
                    await requestJson("/api/admin/integrations/google-sheets", {
                      method: "PATCH",
                      headers: {
                        "Content-Type": "application/json",
                      },
                      body: JSON.stringify({
                        label: googleLabel.trim() || null,
                        accountIdentifier: googleAccountIdentifier.trim() || null,
                        accessToken: googleAccessToken.trim() || undefined,
                        refreshToken: googleRefreshToken.trim() || undefined,
                        clientId: googleClientId.trim() || null,
                        clientSecret: googleClientSecret.trim() || undefined,
                      }),
                    });

                    return "Google Sheets credential saved.";
                  })
                }
                className="inline-flex min-h-11 items-center justify-center rounded-full bg-[var(--ink)] px-5 text-xs font-semibold uppercase tracking-[0.14em] text-white disabled:cursor-not-allowed disabled:opacity-60"
              >
                Save Google credential
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={() =>
                  handleAction(async () => {
                    await requestJson("/api/admin/integrations/google-sheets/test", {
                      method: "POST",
                    });

                    return "Google Sheets credential test passed.";
                  })
                }
                className="inline-flex min-h-11 items-center justify-center rounded-full border border-[var(--line-strong)] bg-white px-5 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--ink)] disabled:cursor-not-allowed disabled:opacity-60"
              >
                Test Google credential
              </button>
            </div>
          </div>
        </section>
      </div>

      <section className="section-card-muted p-4">
        <div className="page-eyebrow">Google Sheet mapping</div>
        <div className="mt-2 text-sm leading-6 text-[var(--ink-soft)]">
          Choose the spreadsheet, tab, and append range that should receive petty-cash
          rows for this project.
        </div>
        <div className="mt-4 grid gap-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <label className="grid gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                Project Google account ID
              </span>
              <input
                value={googleAccountId}
                onChange={(event) => setGoogleAccountId(event.target.value)}
                className="min-h-12 rounded-[1rem] border border-[var(--line)] bg-white px-4 text-[var(--ink)] outline-none transition focus:border-[var(--derby-red)]"
              />
            </label>
            <label className="grid gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                Spreadsheet ID
              </span>
              <input
                value={googleSpreadsheetId}
                onChange={(event) => setGoogleSpreadsheetId(event.target.value)}
                className="min-h-12 rounded-[1rem] border border-[var(--line)] bg-white px-4 text-[var(--ink)] outline-none transition focus:border-[var(--derby-red)]"
              />
            </label>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <label className="grid gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                Spreadsheet name
              </span>
              <input
                value={googleSpreadsheetName}
                onChange={(event) => setGoogleSpreadsheetName(event.target.value)}
                className="min-h-12 rounded-[1rem] border border-[var(--line)] bg-white px-4 text-[var(--ink)] outline-none transition focus:border-[var(--derby-red)]"
              />
            </label>
            <label className="grid gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                Sheet tab
              </span>
              <input
                value={googleSheetTab}
                onChange={(event) => setGoogleSheetTab(event.target.value)}
                className="min-h-12 rounded-[1rem] border border-[var(--line)] bg-white px-4 text-[var(--ink)] outline-none transition focus:border-[var(--derby-red)]"
              />
            </label>
            <label className="grid gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                Append range
              </span>
              <input
                value={googleAppendRange}
                onChange={(event) => setGoogleAppendRange(event.target.value)}
                placeholder="Optional, defaults to tab"
                className="min-h-12 rounded-[1rem] border border-[var(--line)] bg-white px-4 text-[var(--ink)] outline-none transition focus:border-[var(--derby-red)]"
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={isPending}
              onClick={() =>
                handleAction(async () => {
                  await requestJson(`/api/admin/projects/${project.id}/google-sheet`, {
                    method: "PATCH",
                    headers: {
                      "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                      googleAccountId: googleAccountId.trim() || null,
                      googleSpreadsheetId: googleSpreadsheetId.trim() || null,
                      googleSpreadsheetName: googleSpreadsheetName.trim() || null,
                      googleSheetTab: googleSheetTab.trim() || null,
                      googleAppendRange: googleAppendRange.trim() || null,
                    }),
                  });

                  return "Google Sheet mapping saved.";
                })
              }
              className="inline-flex min-h-11 items-center justify-center rounded-full bg-[var(--ink)] px-5 text-xs font-semibold uppercase tracking-[0.14em] text-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              Save Google mapping
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={() =>
                handleAction(async () => {
                  await requestJson(`/api/admin/projects/${project.id}/google-sheet/test`, {
                    method: "POST",
                  });

                  return "Google Sheet mapping test passed.";
                })
              }
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-[var(--line-strong)] bg-white px-5 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--ink)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              Test Google mapping
            </button>
          </div>
        </div>
      </section>

      {feedback ? (
        <div className="rounded-[1rem] border border-[rgba(84,135,103,0.2)] bg-[rgba(84,135,103,0.08)] px-4 py-3 text-sm text-[var(--ink)]">
          {feedback}
        </div>
      ) : null}

      {error ? (
        <div className="rounded-[1rem] border border-[rgba(232,104,89,0.26)] bg-[rgba(232,104,89,0.08)] px-4 py-3 text-sm text-[var(--ink)]">
          {error}
        </div>
      ) : null}
    </div>
  );
}
