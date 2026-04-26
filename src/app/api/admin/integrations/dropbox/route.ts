import { NextRequest, NextResponse } from "next/server";
import { IntegrationProvider } from "@prisma/client";
import {
  getIntegrationCredentialRecord,
  serializeIntegrationCredential,
  upsertDropboxCredential,
} from "@/lib/receipts/admin-integrations";
import {
  requireAdminUser,
  toErrorResponse,
} from "@/lib/receipts/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireAdminUser();
    const record = await getIntegrationCredentialRecord(IntegrationProvider.DROPBOX);

    return NextResponse.json({
      connection: serializeIntegrationCredential(IntegrationProvider.DROPBOX, record),
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    await requireAdminUser();
    const body = (await request.json()) as {
      label?: unknown;
      accountIdentifier?: unknown;
      accessToken?: unknown;
      refreshToken?: unknown;
      appKey?: unknown;
      appSecret?: unknown;
      pathRoot?: unknown;
      selectAdmin?: unknown;
    };

    const record = await upsertDropboxCredential(body);

    return NextResponse.json({
      connection: serializeIntegrationCredential(IntegrationProvider.DROPBOX, record),
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
