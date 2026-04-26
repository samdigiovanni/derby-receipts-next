import { NextRequest, NextResponse } from "next/server";
import { UploadSource } from "@prisma/client";
import {
  ReceiptsApiError,
  requireSessionUser,
  toErrorResponse,
} from "@/lib/receipts/auth";
import {
  createReceiptDraft,
  getAccessibleProjectForUser,
  listReceiptsForProject,
  serializeReceipt,
} from "@/lib/receipts/receipts";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const user = await requireSessionUser();
    const projectId = request.nextUrl.searchParams.get("projectId");

    if (!projectId) {
      throw new ReceiptsApiError(400, "projectId is required");
    }

    const receipts = await listReceiptsForProject({
      projectId,
      user,
    });

    return NextResponse.json({
      receipts: receipts.map(serializeReceipt),
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireSessionUser();
    const body = (await request.json()) as {
      projectId?: unknown;
      uploadSource?: unknown;
      note?: unknown;
    };

    const projectId = typeof body.projectId === "string" ? body.projectId : "";
    const uploadSource =
      body.uploadSource === UploadSource.FILE || body.uploadSource === UploadSource.CAMERA
        ? body.uploadSource
        : null;
    const note =
      typeof body.note === "string" && body.note.trim() ? body.note.trim() : null;

    if (!projectId) {
      throw new ReceiptsApiError(400, "projectId is required");
    }

    if (!uploadSource) {
      throw new ReceiptsApiError(400, "uploadSource must be FILE or CAMERA");
    }

    await getAccessibleProjectForUser(projectId, user);
    const receipt = await createReceiptDraft({
      projectId,
      uploadSource,
      note,
      userId: user.id,
    });

    return NextResponse.json(
      {
        receipt: serializeReceipt(receipt),
      },
      { status: 201 },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
