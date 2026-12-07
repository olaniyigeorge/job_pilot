import { NextResponse } from "next/server";
import { readStore } from "../../../automation/store";
import { requireApiToken } from "../../../lib/api-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const denied = requireApiToken(request);
  if (denied) return denied;

  
  const { jobs } = await readStore();
  return NextResponse.json({ jobs });
}
