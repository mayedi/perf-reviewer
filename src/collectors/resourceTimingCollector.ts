import type { ResourceTimingRecord } from '../types'
import { sortByDuration } from '../utils/sortByDuration'

const MAX_RECORDS = 20

export class ResourceTimingCollector {
  private records: ResourceTimingRecord[] = []
  private observer: PerformanceObserver | undefined

  start(): void {
    if (this.observer) return

    try {
      if (typeof PerformanceObserver === 'undefined') return

      this.observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          this.addEntry(entry as PerformanceResourceTiming)
        }
        this.trim()
      })
      this.observer.observe({ type: 'resource', buffered: true })
    } catch {
      // fail gracefully when resource timing is unsupported
    }
  }

  private addEntry(entry: PerformanceResourceTiming): void {
    const record: ResourceTimingRecord = {
      name: entry.name,
      durationMs: entry.duration,
    }
    if (entry.initiatorType) record.initiatorType = entry.initiatorType
    if (typeof entry.transferSize === 'number') record.transferSize = entry.transferSize
    this.records.push(record)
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

  getRecords(): ResourceTimingRecord[] {
    return sortByDuration(this.records).slice(0, MAX_RECORDS)
  }

  reset(): void {
    this.records = []
    this.stop()
    this.observer = undefined
  }
}
