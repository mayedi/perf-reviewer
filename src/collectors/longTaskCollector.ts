import type { LongTaskRecord } from '../types'
import { sortByDuration } from '../utils/sortByDuration'

const MAX_RECORDS = 20

export class LongTaskCollector {
  private records: LongTaskRecord[] = []
  private observer: PerformanceObserver | undefined

  start(): void {
    if (this.observer) return

    try {
      if (typeof PerformanceObserver === 'undefined') return

      this.observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          this.addEntry(entry)
        }
        this.trim()
      })
      this.observer.observe({ type: 'longtask', buffered: true })
    } catch {
      // longtask is unsupported in many environments; fail gracefully
    }
  }

  private addEntry(entry: PerformanceEntry): void {
    this.records.push({
      name: entry.name || undefined,
      durationMs: entry.duration,
      startTime: entry.startTime,
    })
  }

  private trim(): void {
    if (this.records.length > MAX_RECORDS) {
      this.records = sortByDuration(this.records).slice(0, MAX_RECORDS)
    }
  }

  stop(): void {
    try {
      this.observer?.disconnect()
    } catch {
      // ignore
    }
  }

  getRecords(): LongTaskRecord[] {
    return sortByDuration(this.records).slice(0, MAX_RECORDS)
  }

  reset(): void {
    this.records = []
    this.stop()
    this.observer = undefined
  }
}
