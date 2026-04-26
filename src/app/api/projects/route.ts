import { NextRequest, NextResponse } from "next/server";
import { requireSessionUser, toErrorResponse } from "@/lib/receipts/auth";
import {
  listUserVisibleProjects,
  serializeUserProject,
} from "@/lib/receipts/projects";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    await requireSessionUser();

    const search = request.nextUrl.searchParams.get("search");
    const projects = await listUserVisibleProjects(search);

    return NextResponse.json({
      projects: projects.map(serializeUserProject),
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
