import { NextRequest, NextResponse } from "next/server";
import { getAdminProjectById } from "@/lib/receipts/projects";
import {
  ReceiptsApiError,
  requireAdminUser,
  toErrorResponse,
} from "@/lib/receipts/auth";
import { updateProjectDropboxMapping } from "@/lib/receipts/admin-integrations";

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
      dropboxAccountId?: unknown;
      dropboxNamespaceId?: unknown;
      dropboxFolderPath?: unknown;
      dropboxFolderDisplayName?: unknown;
    };

    const integration = await updateProjectDropboxMapping({
      projectId,
      dropboxAccountId:
        typeof body.dropboxAccountId === "string" ? body.dropboxAccountId.trim() : null,
      dropboxNamespaceId:
        typeof body.dropboxNamespaceId === "string"
          ? body.dropboxNamespaceId.trim()
          : null,
      dropboxFolderPath:
        typeof body.dropboxFolderPath === "string"
          ? body.dropboxFolderPath.trim()
          : null,
      dropboxFolderDisplayName:
        typeof body.dropboxFolderDisplayName === "string"
          ? body.dropboxFolderDisplayName.trim()
          : null,
    });

    return NextResponse.json({
      integration,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
