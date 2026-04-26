import { NextRequest, NextResponse } from "next/server";
import { ProjectStatus, ValidationStatus } from "@prisma/client";
import { db } from "@/lib/db";
import {
  ReceiptsApiError,
  requireAdminUser,
  toErrorResponse,
} from "@/lib/receipts/auth";
import {
  listAdminProjects,
  serializeAdminProject,
} from "@/lib/receipts/projects";

export const dynamic = "force-dynamic";

function parseProjectStatus(value: string | null) {
  if (!value) return null;
  if (value === ProjectStatus.ACTIVE || value === ProjectStatus.INACTIVE) {
    return value;
  }

  throw new ReceiptsApiError(400, "Invalid project status");
}

function parseValidationStatus(value: string | null) {
  if (!value) return null;

  if (
    value === ValidationStatus.UNKNOWN ||
    value === ValidationStatus.HEALTHY ||
    value === ValidationStatus.WARNING ||
    value === ValidationStatus.FAILED
  ) {
    return value;
  }

  throw new ReceiptsApiError(400, "Invalid validation status");
}

export async function GET(request: NextRequest) {
  try {
    await requireAdminUser();

    const search = request.nextUrl.searchParams.get("search");
    const status = parseProjectStatus(request.nextUrl.searchParams.get("status"));
    const validationStatus = parseValidationStatus(
      request.nextUrl.searchParams.get("validationStatus"),
    );

    const projects = await listAdminProjects({
      search,
      status,
      validationStatus,
    });

    return NextResponse.json({
      projects: projects.map(serializeAdminProject),
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    await requireAdminUser();

    const body = (await request.json()) as {
      name?: unknown;
      internalCode?: unknown;
      status?: unknown;
      visibleToUsers?: unknown;
    };

    const name = typeof body.name === "string" ? body.name.trim() : "";
    const internalCode =
      typeof body.internalCode === "string" && body.internalCode.trim()
        ? body.internalCode.trim()
        : null;
    const status =
      typeof body.status === "string" &&
      (body.status === ProjectStatus.ACTIVE || body.status === ProjectStatus.INACTIVE)
        ? body.status
        : ProjectStatus.ACTIVE;
    const visibleToUsers =
      typeof body.visibleToUsers === "boolean" ? body.visibleToUsers : true;

    if (!name) {
      throw new ReceiptsApiError(400, "Project name is required");
    }

    const project = await db.project.create({
      data: {
        name,
        internalCode,
        status,
        visibleToUsers,
      },
      include: {
        integration: true,
      },
    });

    return NextResponse.json(
      {
        project: serializeAdminProject(project),
      },
      { status: 201 },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
