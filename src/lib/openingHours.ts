import opening_hours from "opening_hours";
import type { HoursStatus } from "./types";

export function hoursStatus(
  openingHours: string | undefined,
  at: Date,
): HoursStatus {
  const raw = openingHours?.trim();
  if (!raw) return "unknown";

  try {
    const oh = new opening_hours(raw);
    return oh.getState(at) ? "open" : "closed";
  } catch {
    return "unknown";
  }
}
