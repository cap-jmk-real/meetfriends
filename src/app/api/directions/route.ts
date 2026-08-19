import { NextResponse } from "next/server";
import { isInBerlin } from "@/lib/berlin";
import { transitDirections } from "@/lib/bvgTransit";
import type { PersonInput } from "@/lib/types";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      people: PersonInput[];
      destination: { lat: number; lng: number };
      meetAt?: string;
    };

    if (!body.people?.length || !body.destination) {
      return NextResponse.json({ error: "Missing people or destination" }, { status: 400 });
    }

    if (!isInBerlin(body.destination.lat, body.destination.lng)) {
      return NextResponse.json({ error: "Destination outside Berlin" }, { status: 400 });
    }

    const meetAt = body.meetAt ? new Date(body.meetAt) : undefined;
    const legs = [];
    let failures = 0;

    for (const person of body.people) {
      if (!isInBerlin(person.lat, person.lng)) continue;
      try {
        const leg = await transitDirections(
          { lat: person.lat, lng: person.lng },
          body.destination,
          person.id,
          meetAt ? { arrivalTime: meetAt } : undefined,
        );
        if (leg) legs.push(leg);
      } catch {
        failures += 1;
      }
    }

    if (legs.length === 0 && failures > 0) {
      return NextResponse.json(
        { error: "Transit routing temporarily unavailable. Try again in a moment." },
        { status: 502 },
      );
    }

    return NextResponse.json({ legs });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Directions failed";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
