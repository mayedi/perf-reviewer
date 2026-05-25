import type { PerformanceThresholds } from './types'

export const DEFAULT_THRESHOLDS: PerformanceThresholds = {
  slowApiCallMs: 1000,
  verySlowApiCallMs: 2500,

  slowMeasureMs: 100,
  verySlowMeasureMs: 500,

  slowResourceMs: 1000,
  verySlowResourceMs: 2500,

  longTaskMs: 50,

  lcpGoodMs: 2500,
  lcpNeedsImprovementMs: 4000,

  inpGoodMs: 200,
  inpNeedsImprovementMs: 500,

  clsGood: 0.1,
  clsNeedsImprovement: 0.25,

  ttfbGoodMs: 800,
  ttfbNeedsImprovementMs: 1800,

  componentSlowRenderMs: 16,
  componentVerySlowRenderMs: 50,
}

export function mergeThresholds(
  overrides?: Partial<PerformanceThresholds> | undefined,
): PerformanceThresholds {
  if (!overrides) return DEFAULT_THRESHOLDS
  return { ...DEFAULT_THRESHOLDS, ...overrides }
}
