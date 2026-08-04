import { NextResponse } from "next/server";
import { geocodeBerlin } from "@/lib/photon";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q") ?? "";
  try {
    const hits = await geocodeBerlin(q);
    return NextResponse.json({ hits });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Geocode failed";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
