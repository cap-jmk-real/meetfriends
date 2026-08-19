import { NextResponse } from "next/server";
import { isInBerlin } from "@/lib/berlin";
import { travelDirectionsForMode } from "@/lib/routing";
import type { PersonInput, TravelMode } from "@/lib/types";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      people: PersonInput[];
      destination: { lat: number; lng: number };
      meetAt?: string;
      travelMode?: TravelMode;
    };

    if (!body.people?.length || !body.destination) {
      return NextResponse.json({ error: "Missing people or destination" }, { status: 400 });
    }

    if (!isInBerlin(body.destination.lat, body.destination.lng)) {
      return NextResponse.json({ error: "Destination outside Berlin" }, { status: 400 });
    }

    const mode: TravelMode = body.travelMode ?? "transit";
    const legs = [];
    let failures = 0;

    for (const person of body.people) {
      if (!isInBerlin(person.lat, person.lng)) continue;
      try {
        const leg = await travelDirectionsForMode(
          mode,
          { lat: person.lat, lng: person.lng },
          body.destination,
          person.id,
          body.meetAt,
        );
        if (leg) legs.push(leg);
      } catch {
        failures += 1;
      }
    }

    if (legs.length === 0 && failures > 0) {
      return NextResponse.json(
        { error: "Routing temporarily unavailable. Try again in a moment." },
        { status: 502 },
      );
    }

    return NextResponse.json({ legs });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Directions failed";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
