import { describe, expect, it, vi } from 'vitest'
import { generateReport } from '../src/report/generateReport'
import { DEFAULT_THRESHOLDS } from '../src/thresholds'
import type { ApiCallRecord, MeasurementRecord, ComponentRenderRecord } from '../src/types'

vi.mock('web-vitals', () => ({
  onCLS: vi.fn(),
  onFCP: vi.fn(),
  onINP: vi.fn(),
  onLCP: vi.fn(),
  onTTFB: vi.fn(),
}))

function makeApiCall(overrides: Partial<ApiCallRecord>): ApiCallRecord {
  return {
    name: 'api',
    durationMs: 100,
    success: true,
    timestamp: Date.now(),
    ...overrides,
  }
}

function makeMeasurement(overrides: Partial<MeasurementRecord>): MeasurementRecord {
  return {
    name: 'measure',
    durationMs: 50,
    success: true,
    timestamp: Date.now(),
    ...overrides,
  }
}

function makeRender(overrides: Partial<ComponentRenderRecord>): ComponentRenderRecord {
  return {
    name: 'MyComponent',
    durationMs: 10,
    timestamp: Date.now(),
    ...overrides,
  }
}

const baseConfig = {
  appName: 'test-app',
  sessionId: 'session-123',
  thresholds: DEFAULT_THRESHOLDS,
}

describe('generateReport', () => {
  it('includes app metadata', () => {
    const report = generateReport({
      config: { ...baseConfig, environment: 'production', release: '1.0.0' },
      vitals: new Map(),
      apiCalls: [],
      measurements: [],
      componentRenders: [],
      resources: [],
      longTasks: [],
    })
    expect(report.appName).toBe('test-app')
    expect(report.sessionId).toBe('session-123')
    expect(report.environment).toBe('production')
    expect(report.release).toBe('1.0.0')
    expect(typeof report.generatedAt).toBe('number')
  })

  it('omits optional fields when not provided', () => {
    const report = generateReport({
      config: baseConfig,
      vitals: new Map(),
      apiCalls: [],
      measurements: [],
      componentRenders: [],
      resources: [],
      longTasks: [],
    })
    expect(report.environment).toBeUndefined()
    expect(report.release).toBeUndefined()
    expect(report.navigation).toBeUndefined()
  })

  it('computes correct API call totals, slow, and failed counts', () => {
    const apiCalls = [
      makeApiCall({ success: true, durationMs: 200 }),              // fine
      makeApiCall({ success: true, durationMs: 1200 }),             // slow
      makeApiCall({ success: true, durationMs: 3000 }),             // very slow
      makeApiCall({ success: false, durationMs: 100 }),             // failed
    ]
    const report = generateReport({
      config: baseConfig,
      vitals: new Map(),
      apiCalls,
      measurements: [],
      componentRenders: [],
      resources: [],
      longTasks: [],
    })
    expect(report.apiCalls.total).toBe(4)
    expect(report.apiCalls.failed).toBe(1)
    expect(report.apiCalls.slow).toBe(1)
    expect(report.apiCalls.verySlow).toBe(1)
  })

  it('computes correct measurement totals, slow, and failed counts', () => {
    const measurements = [
      makeMeasurement({ success: true, durationMs: 50 }),
      makeMeasurement({ success: true, durationMs: 200 }),          // slow (>= 100ms)
      makeMeasurement({ success: true, durationMs: 600 }),          // very slow (>= 500ms)
      makeMeasurement({ success: false, durationMs: 20, errorMessage: 'err' }),
    ]
    const report = generateReport({
      config: baseConfig,
      vitals: new Map(),
      apiCalls: [],
      measurements,
      componentRenders: [],
      resources: [],
      longTasks: [],
    })
    expect(report.measurements.total).toBe(4)
    expect(report.measurements.failed).toBe(1)
    expect(report.measurements.slow).toBe(1)
    expect(report.measurements.verySlow).toBe(1)
  })

  it('groups component renders by name correctly', () => {
    const renders = [
      makeRender({ name: 'Header', durationMs: 10 }),
      makeRender({ name: 'Header', durationMs: 30 }),
      makeRender({ name: 'Footer', durationMs: 5 }),
    ]
    const report = generateReport({
      config: baseConfig,
      vitals: new Map(),
      apiCalls: [],
      measurements: [],
      componentRenders: renders,
      resources: [],
      longTasks: [],
    })
    expect(report.components.total).toBe(3)
    const byName = report.components.byName
    const header = byName.find((c) => c.name === 'Header')
    const footer = byName.find((c) => c.name === 'Footer')
    expect(header?.renderCount).toBe(2)
    expect(header?.maxDurationMs).toBe(30)
    expect(footer?.renderCount).toBe(1)
    expect(footer?.maxDurationMs).toBe(5)
  })

  it('sorts slowest records in descending order by duration', () => {
    const apiCalls = [
      makeApiCall({ durationMs: 100 }),
      makeApiCall({ durationMs: 3000 }),
      makeApiCall({ durationMs: 500 }),
    ]
    const report = generateReport({
      config: baseConfig,
      vitals: new Map(),
      apiCalls,
      measurements: [],
      componentRenders: [],
      resources: [],
      longTasks: [],
    })
    const durations = report.apiCalls.slowest.map((c) => c.durationMs)
    expect(durations[0]).toBeGreaterThanOrEqual(durations[1] ?? 0)
    expect(durations[1]).toBeGreaterThanOrEqual(durations[2] ?? 0)
  })

  it('computes averageDurationMs for API calls', () => {
    const apiCalls = [
      makeApiCall({ durationMs: 100 }),
      makeApiCall({ durationMs: 300 }),
    ]
    const report = generateReport({
      config: baseConfig,
      vitals: new Map(),
      apiCalls,
      measurements: [],
      componentRenders: [],
      resources: [],
      longTasks: [],
    })
    expect(report.apiCalls.averageDurationMs).toBe(200)
  })

  it('omits averageDurationMs when there are no API calls', () => {
    const report = generateReport({
      config: baseConfig,
      vitals: new Map(),
      apiCalls: [],
      measurements: [],
      componentRenders: [],
      resources: [],
      longTasks: [],
    })
    expect(report.apiCalls.averageDurationMs).toBeUndefined()
  })

  it('rates web vitals using custom thresholds', () => {
    const vitals = new Map<'CLS' | 'FCP' | 'INP' | 'LCP' | 'TTFB', number>([
      ['LCP', 3000], // default threshold: good < 2500, poor >= 4000 → needs-improvement
    ])
    const report = generateReport({
      config: baseConfig,
      vitals,
      apiCalls: [],
      measurements: [],
      componentRenders: [],
      resources: [],
      longTasks: [],
    })
    expect(report.webVitals.lcp?.rating).toBe('needs-improvement')
    expect(report.webVitals.lcp?.value).toBe(3000)
  })

  it('excludes web vitals that have no data', () => {
    const report = generateReport({
      config: baseConfig,
      vitals: new Map(),
      apiCalls: [],
      measurements: [],
      componentRenders: [],
      resources: [],
      longTasks: [],
    })
    expect(report.webVitals.lcp).toBeUndefined()
    expect(report.webVitals.cls).toBeUndefined()
  })

  it('score is a number between 0 and 100', () => {
    const report = generateReport({
      config: baseConfig,
      vitals: new Map(),
      apiCalls: [],
      measurements: [],
      componentRenders: [],
      resources: [],
      longTasks: [],
    })
    expect(report.score).toBeGreaterThanOrEqual(0)
    expect(report.score).toBeLessThanOrEqual(100)
  })

  it('rating is "good" for a perfect score', () => {
    const report = generateReport({
      config: baseConfig,
      vitals: new Map(),
      apiCalls: [],
      measurements: [],
      componentRenders: [],
      resources: [],
      longTasks: [],
    })
    expect(report.score).toBe(100)
    expect(report.rating).toBe('good')
  })

  it('recommendations appear only when there are relevant issues', () => {
    const cleanReport = generateReport({
      config: baseConfig,
      vitals: new Map(),
      apiCalls: [],
      measurements: [],
      componentRenders: [],
      resources: [],
      longTasks: [],
    })
    expect(cleanReport.recommendations).toHaveLength(0)

    const dirtyReport = generateReport({
      config: baseConfig,
      vitals: new Map(),
      apiCalls: [makeApiCall({ success: false })],
      measurements: [],
      componentRenders: [],
      resources: [],
      longTasks: [],
    })
    expect(dirtyReport.recommendations.length).toBeGreaterThan(0)
  })

  it('includes navigation timing when provided', () => {
    const nav = { domContentLoadedMs: 800, loadEventMs: 1200 }
    const report = generateReport({
      config: baseConfig,
      vitals: new Map(),
      navigation: nav,
      apiCalls: [],
      measurements: [],
      componentRenders: [],
      resources: [],
      longTasks: [],
    })
    expect(report.navigation).toEqual(nav)
  })
})
