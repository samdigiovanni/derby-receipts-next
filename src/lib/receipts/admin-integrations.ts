import {
  IntegrationProvider,
  ValidationStatus,
  type Prisma,
} from "@prisma/client";
import { db } from "@/lib/db";
import { ReceiptsApiError } from "@/lib/receipts/auth";
import { getAdminProjectById } from "@/lib/receipts/projects";
import {
  getDropboxAccessToken,
  getDropboxProviderConfig,
  getGoogleSheetsAccessToken,
  isDropboxProviderConfigured,
  isGoogleSheetsProviderConfigured,
} from "@/lib/receipts/providers";
import { encryptSecret } from "@/lib/receipts/secrets";

function hasNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

type CredentialRecord = Awaited<ReturnType<typeof getIntegrationCredentialRecord>>;

function buildProjectReadiness(input: {
  projectIntegration: {
    dropboxFolderPath: string | null;
    googleSpreadsheetId: string | null;
    googleSheetTab: string | null;
  };
  hasDropboxCredential: boolean;
  hasGoogleSheetsCredential: boolean;
}) {
  return Boolean(
    input.projectIntegration.dropboxFolderPath &&
      input.projectIntegration.googleSpreadsheetId &&
      input.projectIntegration.googleSheetTab &&
      input.hasDropboxCredential &&
      input.hasGoogleSheetsCredential,
  );
}

export async function getIntegrationCredentialRecord(provider: IntegrationProvider) {
  return db.integrationCredential.findUnique({
    where: { provider },
  });
}

export function serializeIntegrationCredential(
  provider: IntegrationProvider,
  record: CredentialRecord,
) {
  const config =
    record?.configJson && typeof record.configJson === "object"
      ? (record.configJson as Record<string, unknown>)
      : {};

  return {
    provider,
    label: record?.label ?? null,
    accountIdentifier: record?.accountIdentifier ?? null,
    isConfigured: Boolean(
      record?.accessTokenEncrypted ||
        record?.refreshTokenEncrypted ||
        record?.clientId,
    ),
    hasAccessToken: Boolean(record?.accessTokenEncrypted),
    hasRefreshToken: Boolean(record?.refreshTokenEncrypted),
    hasClientSecret: Boolean(record?.clientSecretEncrypted),
    clientId: record?.clientId ?? null,
    config,
    lastValidatedAt: record?.lastValidatedAt ?? null,
    lastValidationStatus: record?.lastValidationStatus ?? ValidationStatus.UNKNOWN,
    lastErrorMessage: record?.lastErrorMessage ?? null,
    updatedAt: record?.updatedAt ?? null,
  };
}

async function upsertIntegrationCredential(input: {
  provider: IntegrationProvider;
  label?: string | null;
  accountIdentifier?: string | null;
  accessToken?: string | null;
  refreshToken?: string | null;
  clientId?: string | null;
  clientSecret?: string | null;
  config?: Record<string, unknown>;
}) {
  const existing = await getIntegrationCredentialRecord(input.provider);

  const record = await db.integrationCredential.upsert({
    where: {
      provider: input.provider,
    },
    create: {
      provider: input.provider,
      label: input.label ?? null,
      accountIdentifier: input.accountIdentifier ?? null,
      accessTokenEncrypted: encryptSecret(input.accessToken),
      refreshTokenEncrypted: encryptSecret(input.refreshToken),
      clientId: input.clientId ?? null,
      clientSecretEncrypted: encryptSecret(input.clientSecret),
      configJson: (input.config ?? {}) as Prisma.InputJsonValue,
    },
    update: {
      label: input.label ?? existing?.label ?? null,
      accountIdentifier: input.accountIdentifier ?? existing?.accountIdentifier ?? null,
      accessTokenEncrypted:
        input.accessToken !== undefined
          ? encryptSecret(input.accessToken)
          : existing?.accessTokenEncrypted ?? null,
      refreshTokenEncrypted:
        input.refreshToken !== undefined
          ? encryptSecret(input.refreshToken)
          : existing?.refreshTokenEncrypted ?? null,
      clientId:
        input.clientId !== undefined ? input.clientId : existing?.clientId ?? null,
      clientSecretEncrypted:
        input.clientSecret !== undefined
          ? encryptSecret(input.clientSecret)
          : existing?.clientSecretEncrypted ?? null,
      configJson: (input.config ??
        ((existing?.configJson as Prisma.JsonObject) ?? {})) as Prisma.InputJsonValue,
    },
  });

  return record;
}

export async function upsertDropboxCredential(body: {
  label?: unknown;
  accountIdentifier?: unknown;
  accessToken?: unknown;
  refreshToken?: unknown;
  appKey?: unknown;
  appSecret?: unknown;
  pathRoot?: unknown;
  selectAdmin?: unknown;
}) {
  const existing = await getIntegrationCredentialRecord(IntegrationProvider.DROPBOX);
  const existingConfig =
    existing?.configJson && typeof existing.configJson === "object"
      ? (existing.configJson as Record<string, unknown>)
      : {};

  return upsertIntegrationCredential({
    provider: IntegrationProvider.DROPBOX,
    label: hasNonEmptyString(body.label) ? body.label.trim() : undefined,
    accountIdentifier: hasNonEmptyString(body.accountIdentifier)
      ? body.accountIdentifier.trim()
      : undefined,
    accessToken:
      body.accessToken === null
        ? null
        : hasNonEmptyString(body.accessToken)
          ? body.accessToken.trim()
          : undefined,
    refreshToken:
      body.refreshToken === null
        ? null
        : hasNonEmptyString(body.refreshToken)
          ? body.refreshToken.trim()
          : undefined,
    clientId:
      body.appKey === null
        ? null
        : hasNonEmptyString(body.appKey)
          ? body.appKey.trim()
          : undefined,
    clientSecret:
      body.appSecret === null
        ? null
        : hasNonEmptyString(body.appSecret)
          ? body.appSecret.trim()
          : undefined,
    config: {
      ...existingConfig,
      pathRoot: hasNonEmptyString(body.pathRoot)
        ? body.pathRoot.trim()
        : body.pathRoot === null
          ? null
          : (existingConfig.pathRoot ?? null),
      selectAdmin: hasNonEmptyString(body.selectAdmin)
        ? body.selectAdmin.trim()
        : body.selectAdmin === null
          ? null
          : (existingConfig.selectAdmin ?? null),
    },
  });
}

export async function upsertGoogleSheetsCredential(body: {
  label?: unknown;
  accountIdentifier?: unknown;
  accessToken?: unknown;
  refreshToken?: unknown;
  clientId?: unknown;
  clientSecret?: unknown;
}) {
  return upsertIntegrationCredential({
    provider: IntegrationProvider.GOOGLE_SHEETS,
    label: hasNonEmptyString(body.label) ? body.label.trim() : undefined,
    accountIdentifier: hasNonEmptyString(body.accountIdentifier)
      ? body.accountIdentifier.trim()
      : undefined,
    accessToken:
      body.accessToken === null
        ? null
        : hasNonEmptyString(body.accessToken)
          ? body.accessToken.trim()
          : undefined,
    refreshToken:
      body.refreshToken === null
        ? null
        : hasNonEmptyString(body.refreshToken)
          ? body.refreshToken.trim()
          : undefined,
    clientId:
      body.clientId === null
        ? null
        : hasNonEmptyString(body.clientId)
          ? body.clientId.trim()
          : undefined,
    clientSecret:
      body.clientSecret === null
        ? null
        : hasNonEmptyString(body.clientSecret)
          ? body.clientSecret.trim()
          : undefined,
    config: {},
  });
}

export async function updateIntegrationCredentialValidation(
  provider: IntegrationProvider,
  status: ValidationStatus,
  errorMessage?: string | null,
) {
  return db.integrationCredential.upsert({
    where: { provider },
    create: {
      provider,
      lastValidatedAt: new Date(),
      lastValidationStatus: status,
      lastErrorMessage: errorMessage ?? null,
    },
    update: {
      lastValidatedAt: new Date(),
      lastValidationStatus: status,
      lastErrorMessage: errorMessage ?? null,
    },
  });
}

async function getOrCreateProjectIntegration(projectId: string) {
  return db.projectIntegration.upsert({
    where: { projectId },
    create: { projectId },
    update: {},
  });
}

async function refreshProjectReadiness(projectId: string) {
  const integration = await db.projectIntegration.findUnique({
    where: { projectId },
  });

  if (!integration) {
    return null;
  }

  const hasDropboxCredential = Boolean(
    await isDropboxProviderConfigured(),
  );
  const hasGoogleSheetsCredential = Boolean(
    await isGoogleSheetsProviderConfigured(),
  );

  return db.projectIntegration.update({
    where: { projectId },
    data: {
      isReady: buildProjectReadiness({
        projectIntegration: integration,
        hasDropboxCredential,
        hasGoogleSheetsCredential,
      }),
    },
  });
}

export async function updateProjectDropboxMapping(input: {
  projectId: string;
  dropboxAccountId?: string | null;
  dropboxNamespaceId?: string | null;
  dropboxFolderPath?: string | null;
  dropboxFolderDisplayName?: string | null;
}) {
  await getOrCreateProjectIntegration(input.projectId);

  const integration = await db.projectIntegration.update({
    where: { projectId: input.projectId },
    data: {
      dropboxAccountId: input.dropboxAccountId,
      dropboxNamespaceId: input.dropboxNamespaceId,
      dropboxFolderPath: input.dropboxFolderPath,
      dropboxFolderDisplayName: input.dropboxFolderDisplayName,
    },
  });

  await refreshProjectReadiness(input.projectId);
  return integration;
}

export async function updateProjectGoogleSheetMapping(input: {
  projectId: string;
  googleAccountId?: string | null;
  googleSpreadsheetId?: string | null;
  googleSpreadsheetName?: string | null;
  googleSheetTab?: string | null;
  googleAppendRange?: string | null;
}) {
  await getOrCreateProjectIntegration(input.projectId);

  const integration = await db.projectIntegration.update({
    where: { projectId: input.projectId },
    data: {
      googleAccountId: input.googleAccountId,
      googleSpreadsheetId: input.googleSpreadsheetId,
      googleSpreadsheetName: input.googleSpreadsheetName,
      googleSheetTab: input.googleSheetTab,
      googleAppendRange: input.googleAppendRange,
    },
  });

  await refreshProjectReadiness(input.projectId);
  return integration;
}

export async function testDropboxCredentialConnection() {
  const accessToken = await getDropboxAccessToken();
  const config = await getDropboxProviderConfig();
  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
  };

  if (config.pathRoot) {
    headers["Dropbox-API-Path-Root"] = config.pathRoot;
  }

  if (config.selectAdmin) {
    headers["Dropbox-API-Select-Admin"] = config.selectAdmin;
  }

  const response = await fetch(
    "https://api.dropboxapi.com/2/users/get_current_account",
    {
      method: "POST",
      headers,
      body: "null",
    },
  );

  if (!response.ok) {
    const body = await response.text();
    throw new ReceiptsApiError(
      502,
      `Dropbox connection test failed: ${response.status} ${body}`,
    );
  }

  return response.json();
}

export async function testGoogleSheetsCredentialConnection() {
  await getGoogleSheetsAccessToken();

  return {
    ok: true,
  };
}

export async function testProjectDropboxMapping(projectId: string) {
  const project = await getAdminProjectById(projectId);

  if (!project) {
    throw new ReceiptsApiError(404, "Project not found");
  }

  if (!project.integration?.dropboxFolderPath) {
    throw new ReceiptsApiError(400, "Project Dropbox folder path is not configured");
  }

  const accessToken = await getDropboxAccessToken();
  const config = await getDropboxProviderConfig();
  const body = {
    path: project.integration.dropboxFolderPath,
    include_deleted: false,
  };
  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
  };
  const pathRoot =
    config.pathRoot ||
    (project.integration.dropboxNamespaceId
      ? JSON.stringify({
          ".tag": "root",
          root: project.integration.dropboxNamespaceId,
        })
      : null);

  if (pathRoot) {
    headers["Dropbox-API-Path-Root"] = pathRoot;
  }

  if (config.selectAdmin) {
    headers["Dropbox-API-Select-Admin"] = config.selectAdmin;
  }

  const response = await fetch(
    "https://api.dropboxapi.com/2/files/get_metadata",
    {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    },
  );

  if (!response.ok) {
    const errorText = await response.text();
    await db.projectIntegration.update({
      where: { projectId },
      data: {
        lastValidatedAt: new Date(),
        lastValidationStatus: ValidationStatus.FAILED,
        lastErrorMessage: errorText,
        isReady: false,
      },
    });
    throw new ReceiptsApiError(
      502,
      `Dropbox project mapping test failed: ${response.status} ${errorText}`,
    );
  }

  const payload = await response.json();

  await db.projectIntegration.update({
    where: { projectId },
    data: {
      lastValidatedAt: new Date(),
      lastValidationStatus: ValidationStatus.HEALTHY,
      lastErrorMessage: null,
    },
  });
  await refreshProjectReadiness(projectId);

  return payload;
}

export async function testProjectGoogleSheetMapping(projectId: string) {
  const project = await getAdminProjectById(projectId);

  if (!project) {
    throw new ReceiptsApiError(404, "Project not found");
  }

  if (!project.integration?.googleSpreadsheetId) {
    throw new ReceiptsApiError(400, "Project Google spreadsheet is not configured");
  }

  const accessToken = await getGoogleSheetsAccessToken();
  const response = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      project.integration.googleSpreadsheetId,
    )}?fields=spreadsheetId,properties.title,sheets.properties.title`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  );

  if (!response.ok) {
    const errorText = await response.text();
    await db.projectIntegration.update({
      where: { projectId },
      data: {
        lastValidatedAt: new Date(),
        lastValidationStatus: ValidationStatus.FAILED,
        lastErrorMessage: errorText,
        isReady: false,
      },
    });
    throw new ReceiptsApiError(
      502,
      `Google Sheet mapping test failed: ${response.status} ${errorText}`,
    );
  }

  const payload = (await response.json()) as {
    sheets?: Array<{
      properties?: {
        title?: string;
      };
    }>;
  };

  if (
    project.integration.googleSheetTab &&
    !payload.sheets?.some(
      (sheet) => sheet.properties?.title === project.integration?.googleSheetTab,
    )
  ) {
    await db.projectIntegration.update({
      where: { projectId },
      data: {
        lastValidatedAt: new Date(),
        lastValidationStatus: ValidationStatus.FAILED,
        lastErrorMessage: `Sheet tab "${project.integration.googleSheetTab}" was not found`,
        isReady: false,
      },
    });
    throw new ReceiptsApiError(
      400,
      `Sheet tab "${project.integration.googleSheetTab}" was not found`,
    );
  }

  await db.projectIntegration.update({
    where: { projectId },
    data: {
      lastValidatedAt: new Date(),
      lastValidationStatus: ValidationStatus.HEALTHY,
      lastErrorMessage: null,
    },
  });
  await refreshProjectReadiness(projectId);

  return payload;
}
