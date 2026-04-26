import { NextResponse } from "next/server";
import { testProjectGoogleSheetMapping } from "@/lib/receipts/admin-integrations";
import { requireAdminUser, toErrorResponse } from "@/lib/receipts/auth";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{
    projectId: string;
  }>;
};

export async function POST(_request: Request, context: RouteContext) {
  try {
    await requireAdminUser();
    const { projectId } = await context.params;
    const result = await testProjectGoogleSheetMapping(projectId);

    return NextResponse.json({
      status: "HEALTHY",
      result,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
