import { Buffer } from "node:buffer";
import { IntegrationProvider } from "@prisma/client";
import { db } from "@/lib/db";
import { ReceiptsApiError } from "@/lib/receipts/auth";
import { decryptSecret } from "@/lib/receipts/secrets";

type CachedToken = {
  accessToken: string;
  expiresAt: number;
};

const tokenCache: {
  dropbox?: CachedToken;
  googleSheets?: CachedToken;
} = {};

function hasValue(value: string | undefined | null) {
  return Boolean(value && value.trim());
}

function isTokenFresh(token: CachedToken | undefined) {
  return Boolean(token && Date.now() < token.expiresAt - 60_000);
}

function isEnvDropboxConfigured() {
  return (
    hasValue(process.env.DROPBOX_ACCESS_TOKEN) ||
    (hasValue(process.env.DROPBOX_REFRESH_TOKEN) &&
      hasValue(process.env.DROPBOX_APP_KEY) &&
      hasValue(process.env.DROPBOX_APP_SECRET))
  );
}

function isEnvGoogleSheetsConfigured() {
  return (
    hasValue(process.env.GOOGLE_SHEETS_ACCESS_TOKEN) ||
    (hasValue(process.env.GOOGLE_SHEETS_REFRESH_TOKEN) &&
      hasValue(process.env.GOOGLE_SHEETS_CLIENT_ID ?? process.env.AUTH_GOOGLE_ID) &&
      hasValue(
        process.env.GOOGLE_SHEETS_CLIENT_SECRET ?? process.env.AUTH_GOOGLE_SECRET,
      ))
  );
}

export async function getDropboxProviderConfig() {
  const record = await db.integrationCredential.findUnique({
    where: { provider: IntegrationProvider.DROPBOX },
  });
  const config =
    record?.configJson && typeof record.configJson === "object"
      ? (record.configJson as Record<string, unknown>)
      : {};

  return {
    accessToken: decryptSecret(record?.accessTokenEncrypted),
    refreshToken: decryptSecret(record?.refreshTokenEncrypted),
    appKey: record?.clientId ?? null,
    appSecret: decryptSecret(record?.clientSecretEncrypted),
    pathRoot: typeof config.pathRoot === "string" ? config.pathRoot : null,
    selectAdmin:
      typeof config.selectAdmin === "string" ? config.selectAdmin : null,
  };
}

export async function getGoogleSheetsProviderConfig() {
  const record = await db.integrationCredential.findUnique({
    where: { provider: IntegrationProvider.GOOGLE_SHEETS },
  });

  return {
    accessToken: decryptSecret(record?.accessTokenEncrypted),
    refreshToken: decryptSecret(record?.refreshTokenEncrypted),
    clientId: record?.clientId ?? null,
    clientSecret: decryptSecret(record?.clientSecretEncrypted),
  };
}

export async function isDropboxProviderConfigured() {
  const dbConfig = await getDropboxProviderConfig();

  return Boolean(
    dbConfig.accessToken ||
      (dbConfig.refreshToken && dbConfig.appKey && dbConfig.appSecret) ||
      isEnvDropboxConfigured(),
  );
}

export async function isGoogleSheetsProviderConfigured() {
  const dbConfig = await getGoogleSheetsProviderConfig();

  return Boolean(
    dbConfig.accessToken ||
      (dbConfig.refreshToken && dbConfig.clientId && dbConfig.clientSecret) ||
      isEnvGoogleSheetsConfigured(),
  );
}

async function refreshDropboxAccessTokenWithConfig(input: {
  refreshToken: string;
  appKey: string;
  appSecret: string;
}) {
  const basicAuth = Buffer.from(
    `${input.appKey}:${input.appSecret}`,
  ).toString("base64");
  const response = await fetch("https://api.dropbox.com/oauth2/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${basicAuth}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: input.refreshToken,
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new ReceiptsApiError(
      502,
      `Dropbox token refresh failed: ${response.status} ${body}`,
    );
  }

  const data = (await response.json()) as {
    access_token: string;
    expires_in?: number;
  };

  tokenCache.dropbox = {
    accessToken: data.access_token,
    expiresAt: Date.now() + (data.expires_in ?? 14_400) * 1000,
  };

  return tokenCache.dropbox.accessToken;
}

async function refreshGoogleSheetsAccessTokenWithConfig(input: {
  refreshToken: string;
  clientId: string;
  clientSecret: string;
}) {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      client_id: input.clientId,
      client_secret: input.clientSecret,
      refresh_token: input.refreshToken,
      grant_type: "refresh_token",
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new ReceiptsApiError(
      502,
      `Google token refresh failed: ${response.status} ${body}`,
    );
  }

  const data = (await response.json()) as {
    access_token: string;
    expires_in?: number;
  };

  tokenCache.googleSheets = {
    accessToken: data.access_token,
    expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000,
  };

  return data.access_token;
}

export async function getDropboxAccessToken() {
  const dbConfig = await getDropboxProviderConfig();

  if (isTokenFresh(tokenCache.dropbox)) {
    return tokenCache.dropbox!.accessToken;
  }

  if (dbConfig.refreshToken && dbConfig.appKey && dbConfig.appSecret) {
    return refreshDropboxAccessTokenWithConfig({
      refreshToken: dbConfig.refreshToken,
      appKey: dbConfig.appKey,
      appSecret: dbConfig.appSecret,
    });
  }

  if (dbConfig.accessToken) {
    return dbConfig.accessToken;
  }

  const envAccessToken = process.env.DROPBOX_ACCESS_TOKEN?.trim();

  if (
    hasValue(process.env.DROPBOX_REFRESH_TOKEN) &&
    hasValue(process.env.DROPBOX_APP_KEY) &&
    hasValue(process.env.DROPBOX_APP_SECRET)
  ) {
    return refreshDropboxAccessTokenWithConfig({
      refreshToken: process.env.DROPBOX_REFRESH_TOKEN!,
      appKey: process.env.DROPBOX_APP_KEY!,
      appSecret: process.env.DROPBOX_APP_SECRET!,
    });
  }

  if (envAccessToken) {
    return envAccessToken;
  }

  throw new ReceiptsApiError(500, "Dropbox credentials are not configured");
}

export async function getGoogleSheetsAccessToken() {
  const dbConfig = await getGoogleSheetsProviderConfig();

  if (isTokenFresh(tokenCache.googleSheets)) {
    return tokenCache.googleSheets!.accessToken;
  }

  if (dbConfig.refreshToken && dbConfig.clientId && dbConfig.clientSecret) {
    return refreshGoogleSheetsAccessTokenWithConfig({
      refreshToken: dbConfig.refreshToken,
      clientId: dbConfig.clientId,
      clientSecret: dbConfig.clientSecret,
    });
  }

  if (dbConfig.accessToken) {
    return dbConfig.accessToken;
  }

  const envAccessToken = process.env.GOOGLE_SHEETS_ACCESS_TOKEN?.trim();

  const envClientId =
    process.env.GOOGLE_SHEETS_CLIENT_ID ?? process.env.AUTH_GOOGLE_ID ?? null;
  const envClientSecret =
    process.env.GOOGLE_SHEETS_CLIENT_SECRET ??
    process.env.AUTH_GOOGLE_SECRET ??
    null;

  if (
    hasValue(process.env.GOOGLE_SHEETS_REFRESH_TOKEN) &&
    hasValue(envClientId) &&
    hasValue(envClientSecret)
  ) {
    return refreshGoogleSheetsAccessTokenWithConfig({
      refreshToken: process.env.GOOGLE_SHEETS_REFRESH_TOKEN!,
      clientId: envClientId!,
      clientSecret: envClientSecret!,
    });
  }

  if (envAccessToken) {
    return envAccessToken;
  }

  throw new ReceiptsApiError(500, "Google Sheets credentials are not configured");
}
