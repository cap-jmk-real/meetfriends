import { NextResponse } from "next/server";
import { runMeetupSearch } from "@/lib/search";
import type { SearchInput } from "@/lib/types";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as SearchInput;
    const result = await runMeetupSearch(body);
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Search failed";
    const status =
      message.includes("outside Berlin") ||
      message.includes("at least") ||
      message.includes("Invalid")
        ? 400
        : message.includes("Overpass")
          ? 503
          : 502;
    return NextResponse.json({ error: message }, { status });
  }
}
