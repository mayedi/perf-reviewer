export function getPerformance(): Performance | undefined {
  if (typeof performance !== 'undefined') {
    return performance
  }
  return undefined
}
