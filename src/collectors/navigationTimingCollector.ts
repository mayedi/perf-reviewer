import type { NavigationTimingSummary } from '../types'

export function collectNavigationTiming(): NavigationTimingSummary | undefined {
  try {
    if (typeof performance === 'undefined') return undefined

    const entries = performance.getEntriesByType('navigation')
    const nav = entries[0] as PerformanceNavigationTiming | undefined
    if (!nav) return undefined

    const result: NavigationTimingSummary = {}

    const dcl = nav.domContentLoadedEventEnd - nav.fetchStart
    if (dcl > 0) result.domContentLoadedMs = dcl

    const load = nav.loadEventEnd - nav.fetchStart
    if (load > 0) result.loadEventMs = load

    const response = nav.responseEnd - nav.requestStart
    if (response > 0) result.responseTimeMs = response

    if (typeof nav.transferSize === 'number') {
      result.transferSize = nav.transferSize
    }

    return result
  } catch {
    return undefined
  }
}
