import { NextResponse } from "next/server";
import { IntegrationProvider, ValidationStatus } from "@prisma/client";
import {
  serializeIntegrationCredential,
  testDropboxCredentialConnection,
  updateIntegrationCredentialValidation,
} from "@/lib/receipts/admin-integrations";
import { requireAdminUser, toErrorResponse } from "@/lib/receipts/auth";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    await requireAdminUser();
    const result = await testDropboxCredentialConnection();
    const record = await updateIntegrationCredentialValidation(
      IntegrationProvider.DROPBOX,
      ValidationStatus.HEALTHY,
      null,
    );

    return NextResponse.json({
      status: ValidationStatus.HEALTHY,
      connection: serializeIntegrationCredential(IntegrationProvider.DROPBOX, record),
      result,
    });
  } catch (error) {
    await updateIntegrationCredentialValidation(
      IntegrationProvider.DROPBOX,
      ValidationStatus.FAILED,
      error instanceof Error ? error.message : "Dropbox test failed",
    );
    return toErrorResponse(error);
  }
}
