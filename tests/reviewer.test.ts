import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPerformanceReviewer } from '../src/reviewer'

vi.mock('web-vitals', () => ({
  onCLS: vi.fn(),
  onFCP: vi.fn(),
  onINP: vi.fn(),
  onLCP: vi.fn(),
  onTTFB: vi.fn(),
}))

// Prevent PerformanceObserver from throwing for unsupported entry types
vi.stubGlobal(
  'PerformanceObserver',
  class {
    observe() {}
    disconnect() {}
  },
)

beforeEach(() => {
  vi.restoreAllMocks()
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('createPerformanceReviewer', () => {
  it('creates reviewer with a generated session id', () => {
    const reviewer = createPerformanceReviewer({ appName: 'test-app' })
    const report = reviewer.generateReport()
    expect(report.sessionId).toBeTruthy()
    expect(typeof report.sessionId).toBe('string')
  })

  it('uses a provided session id', () => {
    const reviewer = createPerformanceReviewer({ appName: 'test-app', sessionId: 'explicit-id' })
    expect(reviewer.generateReport().sessionId).toBe('explicit-id')
  })

  it('generates different session ids for different instances', () => {
    const a = createPerformanceReviewer({ appName: 'test-app' }).generateReport().sessionId
    const b = createPerformanceReviewer({ appName: 'test-app' }).generateReport().sessionId
    expect(a).not.toBe(b)
  })

  it('merges custom thresholds with defaults', () => {
    const reviewer = createPerformanceReviewer({
      appName: 'test-app',
      thresholds: { componentSlowRenderMs: 5, componentVerySlowRenderMs: 100 },
    })
    reviewer.recordComponentRender('MyComponent', 20)
    const report = reviewer.generateReport()
    // 20ms is above slow threshold (5ms) but below very slow (100ms)
    expect(report.components.slow).toBe(1)
    expect(report.components.verySlow).toBe(0)
  })

  it('start does not throw in a non-browser-like environment', () => {
    const reviewer = createPerformanceReviewer({ appName: 'test-app' })
    expect(() => reviewer.start()).not.toThrow()
  })

  it('start is idempotent', () => {
    const reviewer = createPerformanceReviewer({ appName: 'test-app' })
    expect(() => {
      reviewer.start()
      reviewer.start()
    }).not.toThrow()
  })

  it('stop does not throw', () => {
    const reviewer = createPerformanceReviewer({ appName: 'test-app' })
    reviewer.start()
    expect(() => reviewer.stop()).not.toThrow()
  })

  it('stop does not throw when not started', () => {
    const reviewer = createPerformanceReviewer({ appName: 'test-app' })
    expect(() => reviewer.stop()).not.toThrow()
  })

  it('reset clears collected records', async () => {
    const reviewer = createPerformanceReviewer({ appName: 'test-app' })
    await reviewer.measure('work', async () => 'done')
    reviewer.recordComponentRender('MyComponent', 100)
    reviewer.reset()
    const report = reviewer.generateReport()
    expect(report.measurements.total).toBe(0)
    expect(report.components.total).toBe(0)
  })
})

describe('measure', () => {
  it('returns the original result', async () => {
    const reviewer = createPerformanceReviewer({ appName: 'test-app' })
    const result = await reviewer.measure('work', async () => 42)
    expect(result).toBe(42)
  })

  it('records success: true', async () => {
    const reviewer = createPerformanceReviewer({ appName: 'test-app' })
    await reviewer.measure('work', async () => 'ok')
    const report = reviewer.generateReport()
    expect(report.measurements.total).toBe(1)
    expect(report.measurements.failed).toBe(0)
  })

  it('records success: false and rethrows the original error', async () => {
    const reviewer = createPerformanceReviewer({ appName: 'test-app' })
    const originalError = new Error('boom')
    await expect(reviewer.measure('work', async () => { throw originalError })).rejects.toThrow('boom')
    const report = reviewer.generateReport()
    expect(report.measurements.failed).toBe(1)
    const failure = report.measurements.failures[0]
    expect(failure?.errorMessage).toBe('boom')
  })

  it('records metadata when provided', async () => {
    const reviewer = createPerformanceReviewer({ appName: 'test-app' })
    await reviewer.measure('work', async () => null, { tag: 'homepage' })
    const report = reviewer.generateReport()
    const record = report.measurements.slowest[0]
    expect(record?.metadata).toEqual({ tag: 'homepage' })
  })
})

describe('trackApiCall', () => {
  it('returns the original Response', async () => {
    const reviewer = createPerformanceReviewer({ appName: 'test-app' })
    const mockResponse = new Response('body', { status: 200 })
    const result = await reviewer.trackApiCall('load', async () => mockResponse)
    expect(result).toBe(mockResponse)
  })

  it('records status, success, and duration', async () => {
    const reviewer = createPerformanceReviewer({ appName: 'test-app' })
    const mockResponse = new Response('ok', { status: 201 })
    await reviewer.trackApiCall('create', async () => mockResponse)
    const report = reviewer.generateReport()
    expect(report.apiCalls.total).toBe(1)
    expect(report.apiCalls.failed).toBe(0)
    const record = report.apiCalls.slowest[0]
    expect(record?.status).toBe(201)
    expect(record?.success).toBe(true)
    expect(typeof record?.durationMs).toBe('number')
    expect((record?.durationMs ?? -1)).toBeGreaterThanOrEqual(0)
  })

  it('records failure: false success for non-ok responses', async () => {
    const reviewer = createPerformanceReviewer({ appName: 'test-app' })
    const mockResponse = new Response('error', { status: 500 })
    await reviewer.trackApiCall('fetch-data', async () => mockResponse)
    const report = reviewer.generateReport()
    expect(report.apiCalls.failed).toBe(1)
  })

  it('records failure and rethrows when fetcher throws', async () => {
    const reviewer = createPerformanceReviewer({ appName: 'test-app' })
    const fetchError = new Error('network failure')
    await expect(
      reviewer.trackApiCall('fetch-data', async () => { throw fetchError }),
    ).rejects.toThrow('network failure')
    const report = reviewer.generateReport()
    expect(report.apiCalls.failed).toBe(1)
    const failure = report.apiCalls.failures[0]
    expect(failure?.errorMessage).toBe('network failure')
  })
})

describe('recordComponentRender', () => {
  it('stores the render duration', () => {
    const reviewer = createPerformanceReviewer({ appName: 'test-app' })
    reviewer.recordComponentRender('HeaderBar', 30)
    const report = reviewer.generateReport()
    expect(report.components.total).toBe(1)
    const record = report.components.slowest[0]
    expect(record?.name).toBe('HeaderBar')
    expect(record?.durationMs).toBe(30)
  })

  it('stores metadata when provided', () => {
    const reviewer = createPerformanceReviewer({ appName: 'test-app' })
    reviewer.recordComponentRender('ProductList', 80, { itemCount: 50 })
    const report = reviewer.generateReport()
    const record = report.components.slowest[0]
    expect(record?.metadata).toEqual({ itemCount: 50 })
  })
})
