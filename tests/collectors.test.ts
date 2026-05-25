import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as webVitals from 'web-vitals'
import { WebVitalsCollector } from '../src/collectors/webVitalsCollector'
import { collectNavigationTiming } from '../src/collectors/navigationTimingCollector'
import { ResourceTimingCollector } from '../src/collectors/resourceTimingCollector'
import { LongTaskCollector } from '../src/collectors/longTaskCollector'

vi.mock('web-vitals', () => ({
  onCLS: vi.fn(),
  onFCP: vi.fn(),
  onINP: vi.fn(),
  onLCP: vi.fn(),
  onTTFB: vi.fn(),
}))

// Build a PerformanceObserver mock that fires the callback immediately on observe()
function makeMockPerfObserver(entries: object[], failObserve = false) {
  return class {
    private callback: (list: { getEntries(): object[] }) => void
    constructor(callback: (list: { getEntries(): object[] }) => void) {
      this.callback = callback
    }
    observe() {
      if (failObserve) throw new Error('unsupported entry type')
      this.callback({ getEntries: () => entries })
    }
    disconnect() {}
  }
}

beforeEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

// ─── WebVitalsCollector ────────────────────────────────────────────────────────

describe('WebVitalsCollector', () => {
  it('start does not throw even in a non-browser-like environment', () => {
    const collector = new WebVitalsCollector()
    expect(() => collector.start()).not.toThrow()
  })

  it('stores vitals when web-vitals callbacks are invoked', () => {
    // Capture the callback registered by onLCP, then fire it manually
    let registeredLcpCallback: ((m: { name: string; value: number }) => void) | undefined
    vi.mocked(webVitals.onLCP).mockImplementation((cb) => {
      registeredLcpCallback = cb as unknown as typeof registeredLcpCallback
    })

    const collector = new WebVitalsCollector()
    collector.start()

    registeredLcpCallback?.({ name: 'LCP', value: 2400 })
    expect(collector.getVitals().get('LCP')).toBe(2400)
  })

  it('does not throw when start is called multiple times', () => {
    const collector = new WebVitalsCollector()
    expect(() => {
      collector.start()
      collector.start()
    }).not.toThrow()
  })

  it('reset clears stored vitals and allows re-start', () => {
    let registeredCb: ((m: { name: string; value: number }) => void) | undefined
    vi.mocked(webVitals.onLCP).mockImplementation((cb) => {
      registeredCb = cb as unknown as typeof registeredCb
    })

    const collector = new WebVitalsCollector()
    collector.start()
    registeredCb?.({ name: 'LCP', value: 3000 })
    expect(collector.getVitals().get('LCP')).toBe(3000)

    collector.reset()
    expect(collector.getVitals().size).toBe(0)
  })
})

// ─── NavigationTimingCollector ────────────────────────────────────────────────

describe('collectNavigationTiming', () => {
  it('returns undefined when performance is unavailable', () => {
    vi.stubGlobal('performance', undefined)
    expect(collectNavigationTiming()).toBeUndefined()
  })

  it('returns undefined when no navigation entries exist', () => {
    vi.stubGlobal('performance', { getEntriesByType: () => [] })
    expect(collectNavigationTiming()).toBeUndefined()
  })

  it('extracts timing fields from a navigation entry', () => {
    const mockNav = {
      fetchStart: 100,
      domContentLoadedEventEnd: 800,
      loadEventEnd: 1200,
      requestStart: 150,
      responseEnd: 400,
      transferSize: 30000,
    }
    vi.stubGlobal('performance', { getEntriesByType: () => [mockNav] })

    const result = collectNavigationTiming()
    expect(result?.domContentLoadedMs).toBe(700)  // 800 - 100
    expect(result?.loadEventMs).toBe(1100)          // 1200 - 100
    expect(result?.responseTimeMs).toBe(250)        // 400 - 150
    expect(result?.transferSize).toBe(30000)
  })

  it('handles missing timing fields gracefully (all zeros)', () => {
    const mockNav = {
      fetchStart: 0,
      domContentLoadedEventEnd: 0,
      loadEventEnd: 0,
      requestStart: 0,
      responseEnd: 0,
    }
    vi.stubGlobal('performance', { getEntriesByType: () => [mockNav] })

    const result = collectNavigationTiming()
    expect(result).toBeDefined()
    expect(result?.domContentLoadedMs).toBeUndefined()
    expect(result?.loadEventMs).toBeUndefined()
    expect(result?.responseTimeMs).toBeUndefined()
  })

  it('does not throw when getEntriesByType throws', () => {
    vi.stubGlobal('performance', {
      getEntriesByType: () => { throw new Error('not supported') },
    })
    expect(() => collectNavigationTiming()).not.toThrow()
    expect(collectNavigationTiming()).toBeUndefined()
  })
})

// ─── ResourceTimingCollector ──────────────────────────────────────────────────

describe('ResourceTimingCollector', () => {
  it('start does not throw when PerformanceObserver is unavailable', () => {
    vi.stubGlobal('PerformanceObserver', undefined)
    const collector = new ResourceTimingCollector()
    expect(() => collector.start()).not.toThrow()
  })

  it('start does not throw when observe throws (unsupported entry type)', () => {
    vi.stubGlobal('PerformanceObserver', makeMockPerfObserver([], true))
    const collector = new ResourceTimingCollector()
    expect(() => collector.start()).not.toThrow()
  })

  it('keeps only the slowest 20 resources when more than 20 are reported', () => {
    const fakeEntries = Array.from({ length: 25 }, (_, i) => ({
      name: `https://example.com/res-${i}`,
      duration: (i + 1) * 10,
      initiatorType: 'script',
      transferSize: 1000,
    }))
    vi.stubGlobal('PerformanceObserver', makeMockPerfObserver(fakeEntries))

    const collector = new ResourceTimingCollector()
    collector.start()

    const records = collector.getRecords()
    expect(records.length).toBeLessThanOrEqual(20)
  })

  it('returns records sorted by duration descending', () => {
    const fakeEntries = [
      { name: 'https://example.com/a', duration: 100, initiatorType: 'script', transferSize: 0 },
      { name: 'https://example.com/b', duration: 5000, initiatorType: 'img', transferSize: 0 },
      { name: 'https://example.com/c', duration: 300, initiatorType: 'fetch', transferSize: 0 },
    ]
    vi.stubGlobal('PerformanceObserver', makeMockPerfObserver(fakeEntries))

    const collector = new ResourceTimingCollector()
    collector.start()
    const records = collector.getRecords()

    expect(records[0]?.durationMs).toBe(5000)
    expect(records[1]?.durationMs).toBe(300)
    expect(records[2]?.durationMs).toBe(100)
  })

  it('reset clears all records', () => {
    const fakeEntries = [
      { name: 'https://example.com/a', duration: 200, initiatorType: 'script', transferSize: 0 },
    ]
    vi.stubGlobal('PerformanceObserver', makeMockPerfObserver(fakeEntries))

    const collector = new ResourceTimingCollector()
    collector.start()
    expect(collector.getRecords().length).toBeGreaterThan(0)

    collector.reset()
    expect(collector.getRecords().length).toBe(0)
  })
})

// ─── LongTaskCollector ────────────────────────────────────────────────────────

describe('LongTaskCollector', () => {
  it('start does not throw when PerformanceObserver is unavailable', () => {
    vi.stubGlobal('PerformanceObserver', undefined)
    const collector = new LongTaskCollector()
    expect(() => collector.start()).not.toThrow()
  })

  it('start does not throw when longtask observe throws (unsupported)', () => {
    vi.stubGlobal('PerformanceObserver', makeMockPerfObserver([], true))
    const collector = new LongTaskCollector()
    expect(() => collector.start()).not.toThrow()
  })

  it('keeps only the slowest 20 long tasks when more than 20 are reported', () => {
    const fakeEntries = Array.from({ length: 25 }, (_, i) => ({
      name: 'self',
      duration: (i + 1) * 10,
      startTime: i * 100,
    }))
    vi.stubGlobal('PerformanceObserver', makeMockPerfObserver(fakeEntries))

    const collector = new LongTaskCollector()
    collector.start()

    const records = collector.getRecords()
    expect(records.length).toBeLessThanOrEqual(20)
  })

  it('returns long tasks sorted by duration descending', () => {
    const fakeEntries = [
      { name: 'self', duration: 55, startTime: 0 },
      { name: 'self', duration: 200, startTime: 100 },
      { name: 'self', duration: 80, startTime: 200 },
    ]
    vi.stubGlobal('PerformanceObserver', makeMockPerfObserver(fakeEntries))

    const collector = new LongTaskCollector()
    collector.start()
    const records = collector.getRecords()

    expect(records[0]?.durationMs).toBe(200)
    expect(records[1]?.durationMs).toBe(80)
    expect(records[2]?.durationMs).toBe(55)
  })

  it('reset clears all records', () => {
    const fakeEntries = [{ name: 'self', duration: 100, startTime: 0 }]
    vi.stubGlobal('PerformanceObserver', makeMockPerfObserver(fakeEntries))

    const collector = new LongTaskCollector()
    collector.start()
    expect(collector.getRecords().length).toBeGreaterThan(0)

    collector.reset()
    expect(collector.getRecords().length).toBe(0)
  })
})
