import { NextRequest, NextResponse } from "next/server";
import { ProjectStatus } from "@prisma/client";
import { db } from "@/lib/db";
import {
  ReceiptsApiError,
  requireAdminUser,
  toErrorResponse,
} from "@/lib/receipts/auth";
import {
  getAdminProjectById,
  serializeAdminProjectDetail,
} from "@/lib/receipts/projects";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{
    projectId: string;
  }>;
};

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    await requireAdminUser();

    const { projectId } = await context.params;
    const project = await getAdminProjectById(projectId);

    if (!project) {
      throw new ReceiptsApiError(404, "Project not found");
    }

    return NextResponse.json({
      project: serializeAdminProjectDetail(project),
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    await requireAdminUser();

    const { projectId } = await context.params;
    const body = (await request.json()) as {
      name?: unknown;
      internalCode?: unknown;
      status?: unknown;
      visibleToUsers?: unknown;
    };

    const existing = await getAdminProjectById(projectId);

    if (!existing) {
      throw new ReceiptsApiError(404, "Project not found");
    }

    const data: {
      name?: string;
      internalCode?: string | null;
      status?: ProjectStatus;
      visibleToUsers?: boolean;
    } = {};

    if (body.name !== undefined) {
      if (typeof body.name !== "string" || !body.name.trim()) {
        throw new ReceiptsApiError(400, "Project name must be a non-empty string");
      }

      data.name = body.name.trim();
    }

    if (body.internalCode !== undefined) {
      if (body.internalCode !== null && typeof body.internalCode !== "string") {
        throw new ReceiptsApiError(400, "Internal code must be a string or null");
      }

      data.internalCode =
        typeof body.internalCode === "string" && body.internalCode.trim()
          ? body.internalCode.trim()
          : null;
    }

    if (body.status !== undefined) {
      if (
        body.status !== ProjectStatus.ACTIVE &&
        body.status !== ProjectStatus.INACTIVE
      ) {
        throw new ReceiptsApiError(400, "Invalid project status");
      }

      data.status = body.status;
    }

    if (body.visibleToUsers !== undefined) {
      if (typeof body.visibleToUsers !== "boolean") {
        throw new ReceiptsApiError(400, "visibleToUsers must be a boolean");
      }

      data.visibleToUsers = body.visibleToUsers;
    }

    const project = await db.project.update({
      where: { id: projectId },
      data,
      include: {
        integration: true,
      },
    });

    return NextResponse.json({
      project: serializeAdminProjectDetail(project),
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
