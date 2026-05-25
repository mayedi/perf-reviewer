export function sortByDuration<T extends { durationMs: number }>(records: T[]): T[] {
  return [...records].sort((a, b) => b.durationMs - a.durationMs)
}
