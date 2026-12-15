import { NextResponse } from "next/server";
import { loadWidgetView } from "@/lib/widget-service";

/**
 * The iPhone widget's one read. GET only, no session, writes nothing — see
 * `widget-service.ts` for why it answers without one and what it leaves out.
 * The widget asks when iOS reloads it; nothing here schedules anything.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  const view = await loadWidgetView();
  if (!view) return NextResponse.json({ error: "No character yet." }, { status: 404 });
  return NextResponse.json(view, { headers: { "Cache-Control": "no-store" } });
}
