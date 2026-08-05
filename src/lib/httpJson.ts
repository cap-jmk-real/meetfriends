/** Parse JSON from an HTTP body; reject HTML/XML error pages from upstreams. */
export async function readResponseJson<T>(res: Response): Promise<T> {
  const text = await res.text();
  const trimmed = text.trimStart();

  if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) {
    const hint = trimmed.startsWith("<")
      ? "upstream returned HTML instead of JSON"
      : "invalid JSON response";
    throw new Error(
      res.ok ? hint : `${hint} (HTTP ${res.status})`,
    );
  }

  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(`invalid JSON response (HTTP ${res.status})`);
  }
}
