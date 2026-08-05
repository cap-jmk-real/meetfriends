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
    const friendly =
      message.includes("HTML") ||
      message.includes("invalid JSON") ||
      message.includes("Overpass")
        ? "Venue lookup timed out — try fewer categories or try again."
        : message;
    const status =
      message.includes("outside Berlin") ||
      message.includes("at least") ||
      message.includes("Invalid")
        ? 400
        : friendly !== message || message.includes("Overpass")
          ? 503
          : 502;
    return NextResponse.json({ error: friendly }, { status });
  }
}
