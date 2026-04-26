import { NextRequest, NextResponse } from "next/server";
import { getAdminProjectById } from "@/lib/receipts/projects";
import {
  ReceiptsApiError,
  requireAdminUser,
  toErrorResponse,
} from "@/lib/receipts/auth";
import { updateProjectGoogleSheetMapping } from "@/lib/receipts/admin-integrations";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{
    projectId: string;
  }>;
};

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    await requireAdminUser();
    const { projectId } = await context.params;
    const existing = await getAdminProjectById(projectId);

    if (!existing) {
      throw new ReceiptsApiError(404, "Project not found");
    }

    const body = (await request.json()) as {
      googleAccountId?: unknown;
      googleSpreadsheetId?: unknown;
      googleSpreadsheetName?: unknown;
      googleSheetTab?: unknown;
      googleAppendRange?: unknown;
    };

    const integration = await updateProjectGoogleSheetMapping({
      projectId,
      googleAccountId:
        typeof body.googleAccountId === "string" ? body.googleAccountId.trim() : null,
      googleSpreadsheetId:
        typeof body.googleSpreadsheetId === "string"
          ? body.googleSpreadsheetId.trim()
          : null,
      googleSpreadsheetName:
        typeof body.googleSpreadsheetName === "string"
          ? body.googleSpreadsheetName.trim()
          : null,
      googleSheetTab:
        typeof body.googleSheetTab === "string" ? body.googleSheetTab.trim() : null,
      googleAppendRange:
        typeof body.googleAppendRange === "string"
          ? body.googleAppendRange.trim()
          : null,
    });

    return NextResponse.json({
      integration,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
