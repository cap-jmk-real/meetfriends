import type { ShareMeetupState } from "./types";

function base64UrlEncode(json: string): string {
  const bytes = new TextEncoder().encode(json);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}

function base64UrlDecode(input: string): string | null {
  try {
    const pad = (4 - (input.length % 4)) % 4;
    const padded = input + "=".repeat(pad);
    const binary = atob(padded.replace(/-/g, "+").replace(/_/g, "/"));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

export function encodeState(state: ShareMeetupState): string {
  return base64UrlEncode(JSON.stringify(normalizeState(state)));
}

export function decodeState(token: string): ShareMeetupState | null {
  const json = base64UrlDecode(token);
  if (!json) return null;
  try {
    const parsed = JSON.parse(json);
    if (!parsed || typeof parsed !== "object") return null;
    if (!Array.isArray(parsed.people) || !Array.isArray(parsed.categories)) {
      return null;
    }
    return normalizeState(parsed as ShareMeetupState);
  } catch {
    return null;
  }
}

function normalizeState(state: ShareMeetupState): ShareMeetupState {
  const people = state.people
    .filter(
      (p) =>
        typeof p.lat === "number" &&
        typeof p.lng === "number" &&
        Number.isFinite(p.lat) &&
        Number.isFinite(p.lng),
    )
    .map((p) => ({
      name: p.name?.trim() ? p.name.trim() : undefined,
      lat: p.lat,
      lng: p.lng,
    }));

  const categories = (state.categories ?? []).filter(
    (c) => typeof c === "string",
  );

  const meetAt =
    typeof state.meetAt === "string" && state.meetAt ? state.meetAt : "";

  return { people, categories, meetAt };
}

export function stateToUrl(state: ShareMeetupState): string {
  const token = encodeState(state);
  return `/?s=${encodeURIComponent(token)}`;
}
