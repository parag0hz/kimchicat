import { NextResponse } from "next/server";
import { confirmSession } from "@/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  let body: { id?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Failed to parse request body" }, { status: 400 });
  }
  const id = typeof body.id === "string" ? body.id : "";
  if (!id) {
    return NextResponse.json({ error: "`id` is required." }, { status: 400 });
  }
  const s = confirmSession(id);
  if (!s) {
    return NextResponse.json({ error: "Session not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true, id: s.id, status: s.status });
}
