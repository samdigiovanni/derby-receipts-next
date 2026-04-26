import {
  type Prisma,
  ProjectStatus,
  ValidationStatus,
} from "@prisma/client";
import { db } from "@/lib/db";

function buildProjectSearchWhere(search: string | null | undefined): Prisma.ProjectWhereInput {
  const trimmed = search?.trim();

  if (!trimmed) {
    return {};
  }

  return {
    OR: [
      { name: { contains: trimmed, mode: "insensitive" } },
      { internalCode: { contains: trimmed, mode: "insensitive" } },
    ],
  };
}

export async function listUserVisibleProjects(search?: string | null) {
  return db.project.findMany({
    where: {
      visibleToUsers: true,
      status: ProjectStatus.ACTIVE,
      ...buildProjectSearchWhere(search),
    },
    include: {
      integration: true,
    },
    orderBy: [{ name: "asc" }],
  });
}

export async function listAdminProjects(options?: {
  search?: string | null;
  status?: ProjectStatus | null;
  validationStatus?: ValidationStatus | null;
}) {
  const where: Prisma.ProjectWhereInput = {
    ...buildProjectSearchWhere(options?.search),
  };

  if (options?.status) {
    where.status = options.status;
  }

  if (options?.validationStatus) {
    where.integration = {
      is: {
        lastValidationStatus: options.validationStatus,
      },
    };
  }

  return db.project.findMany({
    where,
    include: {
      integration: true,
    },
    orderBy: [{ updatedAt: "desc" }, { name: "asc" }],
  });
}

export async function getAdminProjectById(projectId: string) {
  return db.project.findUnique({
    where: { id: projectId },
    include: {
      integration: true,
    },
  });
}

export function serializeUserProject(
  project: Awaited<ReturnType<typeof listUserVisibleProjects>>[number],
) {
  return {
    id: project.id,
    name: project.name,
    internalCode: project.internalCode,
    statusSummary: project.integration?.isReady
      ? "Dropbox + tracker connected"
      : "Setup still in progress",
    isReady: project.integration?.isReady ?? false,
  };
}

export function serializeAdminProject(
  project: Awaited<ReturnType<typeof listAdminProjects>>[number],
) {
  return {
    id: project.id,
    name: project.name,
    internalCode: project.internalCode,
    status: project.status,
    visibleToUsers: project.visibleToUsers,
    dropboxStatus: project.integration?.dropboxFolderPath
      ? project.integration.lastValidationStatus
      : ValidationStatus.UNKNOWN,
    googleSheetStatus: project.integration?.googleSpreadsheetId
      ? project.integration.lastValidationStatus
      : ValidationStatus.UNKNOWN,
    isReady: project.integration?.isReady ?? false,
    lastValidatedAt: project.integration?.lastValidatedAt ?? null,
    updatedAt: project.updatedAt,
  };
}

export function serializeAdminProjectDetail(
  project: NonNullable<Awaited<ReturnType<typeof getAdminProjectById>>>,
) {
  return {
    id: project.id,
    name: project.name,
    internalCode: project.internalCode,
    status: project.status,
    visibleToUsers: project.visibleToUsers,
    integration: project.integration
      ? {
          dropboxAccountId: project.integration.dropboxAccountId,
          dropboxNamespaceId: project.integration.dropboxNamespaceId,
          dropboxFolderPath: project.integration.dropboxFolderPath,
          dropboxFolderDisplayName: project.integration.dropboxFolderDisplayName,
          googleAccountId: project.integration.googleAccountId,
          googleSpreadsheetId: project.integration.googleSpreadsheetId,
          googleSpreadsheetName: project.integration.googleSpreadsheetName,
          googleSheetTab: project.integration.googleSheetTab,
          googleAppendRange: project.integration.googleAppendRange,
          isReady: project.integration.isReady,
          lastValidatedAt: project.integration.lastValidatedAt,
          lastValidationStatus: project.integration.lastValidationStatus,
          lastErrorMessage: project.integration.lastErrorMessage,
        }
      : null,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
  };
}
