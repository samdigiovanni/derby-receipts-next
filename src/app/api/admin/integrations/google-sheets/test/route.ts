import { NextResponse } from "next/server";
import { IntegrationProvider, ValidationStatus } from "@prisma/client";
import {
  serializeIntegrationCredential,
  testGoogleSheetsCredentialConnection,
  updateIntegrationCredentialValidation,
} from "@/lib/receipts/admin-integrations";
import { requireAdminUser, toErrorResponse } from "@/lib/receipts/auth";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    await requireAdminUser();
    const result = await testGoogleSheetsCredentialConnection();
    const record = await updateIntegrationCredentialValidation(
      IntegrationProvider.GOOGLE_SHEETS,
      ValidationStatus.HEALTHY,
      null,
    );

    return NextResponse.json({
      status: ValidationStatus.HEALTHY,
      connection: serializeIntegrationCredential(
        IntegrationProvider.GOOGLE_SHEETS,
        record,
      ),
      result,
    });
  } catch (error) {
    await updateIntegrationCredentialValidation(
      IntegrationProvider.GOOGLE_SHEETS,
      ValidationStatus.FAILED,
      error instanceof Error ? error.message : "Google Sheets test failed",
    );
    return toErrorResponse(error);
  }
}
