import { describe, expect, it } from 'vitest'
import { generateRecommendations } from '../src/report/recommendations'
import { DEFAULT_THRESHOLDS } from '../src/thresholds'
import type { PerformanceReport } from '../src/types'

type Input = Pick<
  PerformanceReport,
  'webVitals' | 'apiCalls' | 'measurements' | 'components' | 'resources' | 'longTasks'
>

function makeVital(
  value: number,
  rating: 'good' | 'needs-improvement' | 'poor',
): { value: number; rating: 'good' | 'needs-improvement' | 'poor'; description: string } {
  return { value, rating, description: '' }
}

const emptyInput: Input = {
  webVitals: {},
  apiCalls: { total: 0, failed: 0, slow: 0, verySlow: 0, slowest: [], failures: [] },
  measurements: { total: 0, failed: 0, slow: 0, verySlow: 0, slowest: [], failures: [] },
  components: { total: 0, slow: 0, verySlow: 0, slowest: [], byName: [] },
  resources: { totalTracked: 0, slow: 0, verySlow: 0, slowest: [] },
  longTasks: { totalTracked: 0, slowest: [] },
}

describe('generateRecommendations', () => {
  it('returns no recommendations for a clean report', () => {
    const recs = generateRecommendations(emptyInput, DEFAULT_THRESHOLDS)
    expect(recs).toHaveLength(0)
  })

  it('recommends improving LCP when it is poor', () => {
    const input: Input = {
      ...emptyInput,
      webVitals: { lcp: makeVital(5000, 'poor') },
    }
    const recs = generateRecommendations(input, DEFAULT_THRESHOLDS)
    expect(recs.some((r) => r.includes('Largest Contentful Paint'))).toBe(true)
  })

  it('recommends improving INP when it needs improvement', () => {
    const input: Input = {
      ...emptyInput,
      webVitals: { inp: makeVital(300, 'needs-improvement') },
    }
    const recs = generateRecommendations(input, DEFAULT_THRESHOLDS)
    expect(recs.some((r) => r.includes('Interaction to Next Paint'))).toBe(true)
  })

  it('recommends reviewing CLS when poor', () => {
    const input: Input = {
      ...emptyInput,
      webVitals: { cls: makeVital(0.3, 'poor') },
    }
    const recs = generateRecommendations(input, DEFAULT_THRESHOLDS)
    expect(recs.some((r) => r.includes('Cumulative Layout Shift'))).toBe(true)
  })

  it('does not recommend LCP improvements when LCP is good', () => {
    const input: Input = {
      ...emptyInput,
      webVitals: { lcp: makeVital(1000, 'good') },
    }
    const recs = generateRecommendations(input, DEFAULT_THRESHOLDS)
    expect(recs.some((r) => r.includes('Largest Contentful Paint'))).toBe(false)
  })

  it('recommends checking API calls when slow calls exist', () => {
    const input: Input = {
      ...emptyInput,
      apiCalls: { total: 2, failed: 0, slow: 2, verySlow: 0, slowest: [], failures: [] },
    }
    const recs = generateRecommendations(input, DEFAULT_THRESHOLDS)
    expect(recs.some((r) => r.includes('API call'))).toBe(true)
  })

  it('recommends reviewing failed API calls', () => {
    const input: Input = {
      ...emptyInput,
      apiCalls: { total: 3, failed: 3, slow: 0, verySlow: 0, slowest: [], failures: [] },
    }
    const recs = generateRecommendations(input, DEFAULT_THRESHOLDS)
    expect(recs.some((r) => r.includes('failed'))).toBe(true)
  })

  it('does not recommend reviewing API calls when all succeed and none are slow', () => {
    const input: Input = {
      ...emptyInput,
      apiCalls: { total: 5, failed: 0, slow: 0, verySlow: 0, slowest: [], failures: [] },
    }
    const recs = generateRecommendations(input, DEFAULT_THRESHOLDS)
    expect(recs.some((r) => r.includes('API call'))).toBe(false)
  })

  it('recommends addressing long tasks when detected', () => {
    const input: Input = {
      ...emptyInput,
      longTasks: { totalTracked: 3, slowest: [] },
    }
    const recs = generateRecommendations(input, DEFAULT_THRESHOLDS)
    expect(recs.some((r) => r.includes('Long tasks') || r.includes('long task'))).toBe(true)
  })

  it('recommends checking slow components with example names', () => {
    const input: Input = {
      ...emptyInput,
      components: {
        total: 1,
        slow: 1,
        verySlow: 0,
        slowest: [{ name: 'CheckoutForm', durationMs: 30, timestamp: Date.now() }],
        byName: [],
      },
    }
    const recs = generateRecommendations(input, DEFAULT_THRESHOLDS)
    expect(recs.some((r) => r.includes('component render'))).toBe(true)
    expect(recs.some((r) => r.includes('CheckoutForm'))).toBe(true)
  })

  it('recommends reviewing slow resources when very slow ones exist', () => {
    const input: Input = {
      ...emptyInput,
      resources: { totalTracked: 5, slow: 2, verySlow: 2, slowest: [] },
    }
    const recs = generateRecommendations(input, DEFAULT_THRESHOLDS)
    expect(recs.some((r) => r.includes('resources'))).toBe(true)
  })

  it('uses the threshold value in the slow API call recommendation', () => {
    const input: Input = {
      ...emptyInput,
      apiCalls: { total: 1, failed: 0, slow: 1, verySlow: 0, slowest: [], failures: [] },
    }
    const recs = generateRecommendations(input, DEFAULT_THRESHOLDS)
    expect(recs.some((r) => r.includes('1000ms'))).toBe(true)
  })
})
