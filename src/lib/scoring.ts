export type Score = {
  maxSeconds: number;
  avgSeconds: number;
};

export function scoreCandidate(timesSeconds: number[]): Score {
  if (timesSeconds.length === 0) {
    return { maxSeconds: Number.POSITIVE_INFINITY, avgSeconds: Number.POSITIVE_INFINITY };
  }
  const maxSeconds = Math.max(...timesSeconds);
  const avgSeconds =
    timesSeconds.reduce((sum, t) => sum + t, 0) / timesSeconds.length;
  return { maxSeconds, avgSeconds };
}

/** Sort by max travel time, then average (ascending = fairer / closer). */
export function rankCandidates<T extends { timesSeconds: number[] }>(
  items: T[],
): T[] {
  return [...items].sort((a, b) => {
    const sa = scoreCandidate(a.timesSeconds);
    const sb = scoreCandidate(b.timesSeconds);
    if (sa.maxSeconds !== sb.maxSeconds) {
      return sa.maxSeconds - sb.maxSeconds;
    }
    return sa.avgSeconds - sb.avgSeconds;
  });
}

export function formatDuration(seconds: number): string {
  const m = Math.round(seconds / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem === 0 ? `${h} h` : `${h} h ${rem} min`;
}
