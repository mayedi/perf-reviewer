import { onCLS, onFCP, onINP, onLCP, onTTFB } from 'web-vitals'
import type { Metric } from 'web-vitals'

export type WebVitalName = 'CLS' | 'FCP' | 'INP' | 'LCP' | 'TTFB'

export class WebVitalsCollector {
  private vitals = new Map<WebVitalName, number>()
  private started = false

  start(): void {
    if (this.started) return
    this.started = true

    try {
      const store = (m: Metric) => this.vitals.set(m.name as WebVitalName, m.value)
      onCLS(store)
      onFCP(store)
      onINP(store)
      onLCP(store)
      onTTFB(store)
    } catch {
      // fail gracefully in non-browser environments
    }
  }

  getVitals(): ReadonlyMap<WebVitalName, number> {
    return this.vitals
  }

  reset(): void {
    this.vitals.clear()
    this.started = false
  }
}
