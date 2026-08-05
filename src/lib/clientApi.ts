type JsonBody = Record<string, unknown> | unknown[];

/** Parse a browser fetch response as JSON; surface HTML error pages clearly. */
export async function readClientJson<T extends JsonBody>(
  res: Response,
): Promise<T> {
  const text = await res.text();
  const trimmed = text.trimStart();

  if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) {
    if (trimmed.startsWith("<")) {
      throw new Error(
        res.ok
          ? "Server returned an unexpected HTML page. Try again in a moment."
          : "Search timed out or the server is busy — try fewer categories or people.",
      );
    }
    throw new Error(
      res.ok ? "Invalid server response." : `Request failed (${res.status}).`,
    );
  }

  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error("Invalid server response.");
  }
}
