import { describe, expect, it } from 'vitest'
import { calculateScore, scoreToRating } from '../src/report/score'
import type { MetricReview } from '../src/types'

function makeVital(rating: MetricReview['rating']): MetricReview {
  return { value: 0, rating, description: '' }
}

const emptyInput = {
  webVitals: {},
  apiCalls: { failed: 0, slow: 0, verySlow: 0 },
  measurements: { failed: 0, slow: 0, verySlow: 0 },
  components: { slow: 0, verySlow: 0 },
  longTasks: { totalTracked: 0 },
  resources: { verySlow: 0 },
}

describe('calculateScore', () => {
  it('returns 100 for a perfect report', () => {
    expect(calculateScore(emptyInput)).toBe(100)
  })

  it('deducts 15 per poor Web Vital', () => {
    const score = calculateScore({
      ...emptyInput,
      webVitals: { lcp: makeVital('poor') },
    })
    expect(score).toBe(85)
  })

  it('deducts 7 per needs-improvement Web Vital', () => {
    const score = calculateScore({
      ...emptyInput,
      webVitals: { lcp: makeVital('needs-improvement') },
    })
    expect(score).toBe(93)
  })

  it('accumulates deductions across multiple poor vitals', () => {
    const score = calculateScore({
      ...emptyInput,
      webVitals: {
        lcp: makeVital('poor'),
        inp: makeVital('poor'),
      },
    })
    expect(score).toBe(70)
  })

  it('deducts 5 per failed API call capped at 20', () => {
    const scoreOne = calculateScore({
      ...emptyInput,
      apiCalls: { failed: 1, slow: 0, verySlow: 0 },
    })
    expect(scoreOne).toBe(95)

    const scoreCapped = calculateScore({
      ...emptyInput,
      apiCalls: { failed: 10, slow: 0, verySlow: 0 }, // 50 → capped at 20
    })
    expect(scoreCapped).toBe(80)
  })

  it('deducts 3 per slow API call capped at 15', () => {
    const score = calculateScore({
      ...emptyInput,
      apiCalls: { failed: 0, slow: 3, verySlow: 0 },
    })
    expect(score).toBe(91)

    const scoreCapped = calculateScore({
      ...emptyInput,
      apiCalls: { failed: 0, slow: 10, verySlow: 0 }, // 30 → capped at 15
    })
    expect(scoreCapped).toBe(85)
  })

  it('deducts 6 per very slow API call capped at 24', () => {
    const score = calculateScore({
      ...emptyInput,
      apiCalls: { failed: 0, slow: 0, verySlow: 2 },
    })
    expect(score).toBe(88)

    const scoreCapped = calculateScore({
      ...emptyInput,
      apiCalls: { failed: 0, slow: 0, verySlow: 10 }, // 60 → capped at 24
    })
    expect(scoreCapped).toBe(76)
  })

  it('deducts for long tasks capped at 15', () => {
    const scoreOne = calculateScore({
      ...emptyInput,
      longTasks: { totalTracked: 1 },
    })
    expect(scoreOne).toBe(97)

    const scoreCapped = calculateScore({
      ...emptyInput,
      longTasks: { totalTracked: 10 }, // 30 → capped at 15
    })
    expect(scoreCapped).toBe(85)
  })

  it('deducts for very slow resources capped at 15', () => {
    const score = calculateScore({
      ...emptyInput,
      resources: { verySlow: 2 },
    })
    expect(score).toBe(94)
  })

  it('never returns a score below 0', () => {
    const score = calculateScore({
      webVitals: {
        lcp: makeVital('poor'),
        inp: makeVital('poor'),
        cls: makeVital('poor'),
        fcp: makeVital('poor'),
        ttfb: makeVital('poor'),
      },
      apiCalls: { failed: 10, slow: 10, verySlow: 10 },
      measurements: { failed: 10, slow: 10, verySlow: 10 },
      components: { slow: 10, verySlow: 10 },
      longTasks: { totalTracked: 10 },
      resources: { verySlow: 10 },
    })
    expect(score).toBe(0)
  })

  it('never returns a score above 100', () => {
    const score = calculateScore(emptyInput)
    expect(score).toBeLessThanOrEqual(100)
  })
})

describe('scoreToRating', () => {
  it('returns good for score >= 90', () => {
    expect(scoreToRating(100)).toBe('good')
    expect(scoreToRating(90)).toBe('good')
  })

  it('returns needs-improvement for score >= 60 and < 90', () => {
    expect(scoreToRating(89)).toBe('needs-improvement')
    expect(scoreToRating(60)).toBe('needs-improvement')
  })

  it('returns poor for score < 60', () => {
    expect(scoreToRating(59)).toBe('poor')
    expect(scoreToRating(0)).toBe('poor')
  })
})
