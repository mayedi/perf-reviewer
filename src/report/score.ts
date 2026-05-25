import type { MetricReview } from '../types'

type ScoreInput = {
  webVitals: {
    cls?: MetricReview | undefined
    lcp?: MetricReview | undefined
    inp?: MetricReview | undefined
    fcp?: MetricReview | undefined
    ttfb?: MetricReview | undefined
  }
  apiCalls: { failed: number; slow: number; verySlow: number }
  measurements: { failed: number; slow: number; verySlow: number }
  components: { slow: number; verySlow: number }
  longTasks: { totalTracked: number }
  resources: { verySlow: number }
}

function penalize(count: number, perItem: number, max: number): number {
  return Math.min(count * perItem, max)
}

export function calculateScore(input: ScoreInput): number {
  let deduction = 0

  const vitals = [
    input.webVitals.cls,
    input.webVitals.lcp,
    input.webVitals.inp,
    input.webVitals.fcp,
    input.webVitals.ttfb,
  ]
  for (const vital of vitals) {
    if (!vital) continue
    if (vital.rating === 'poor') deduction += 15
    else if (vital.rating === 'needs-improvement') deduction += 7
  }

  deduction += penalize(input.apiCalls.failed, 5, 20)
  deduction += penalize(input.apiCalls.slow, 3, 15)
  deduction += penalize(input.apiCalls.verySlow, 6, 24)

  deduction += penalize(input.measurements.failed, 4, 16)
  deduction += penalize(input.measurements.slow, 2, 10)
  deduction += penalize(input.measurements.verySlow, 5, 20)

  deduction += penalize(input.components.slow, 2, 10)
  deduction += penalize(input.components.verySlow, 5, 20)

  deduction += penalize(input.longTasks.totalTracked, 3, 15)
  deduction += penalize(input.resources.verySlow, 3, 15)

  return Math.max(0, Math.min(100, 100 - deduction))
}

export function scoreToRating(score: number): 'good' | 'needs-improvement' | 'poor' {
  if (score >= 90) return 'good'
  if (score >= 60) return 'needs-improvement'
  return 'poor'
}
