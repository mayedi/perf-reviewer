import type {
  ApiCallRecord,
  ComponentRenderRecord,
  MeasurementRecord,
  NavigationTimingSummary,
  PerformanceReport,
  PerformanceReviewerConfig,
  PerformanceThresholds,
} from './types'
import { mergeThresholds } from './thresholds'
import { createId } from './utils/createId'
import { now } from './utils/now'
import { WebVitalsCollector } from './collectors/webVitalsCollector'
import { collectNavigationTiming } from './collectors/navigationTimingCollector'
import { ResourceTimingCollector } from './collectors/resourceTimingCollector'
import { LongTaskCollector } from './collectors/longTaskCollector'
import { generateReport } from './report/generateReport'

type ResolvedConfig = {
  appName: string
  environment?: string | undefined
  release?: string | undefined
  sessionId: string
  thresholds: PerformanceThresholds
}

export class PerformanceReviewer {
  private readonly config: ResolvedConfig
  private readonly webVitals: WebVitalsCollector
  private readonly resources: ResourceTimingCollector
  private readonly longTasks: LongTaskCollector

  private navigation: NavigationTimingSummary | undefined
  private apiCallRecords: ApiCallRecord[] = []
  private measurementRecords: MeasurementRecord[] = []
  private componentRenderRecords: ComponentRenderRecord[] = []
  private running = false

  constructor(config: PerformanceReviewerConfig) {
    this.config = {
      appName: config.appName,
      sessionId: config.sessionId ?? createId(),
      thresholds: mergeThresholds(config.thresholds),
    }
    if (config.environment !== undefined) this.config.environment = config.environment
    if (config.release !== undefined) this.config.release = config.release

    this.webVitals = new WebVitalsCollector()
    this.resources = new ResourceTimingCollector()
    this.longTasks = new LongTaskCollector()
  }

  start(): void {
    if (this.running) return
    this.running = true
    this.navigation = collectNavigationTiming()
    this.webVitals.start()
    this.resources.start()
    this.longTasks.start()
  }

  stop(): void {
    if (!this.running) return
    this.running = false
    this.resources.stop()
    this.longTasks.stop()
  }

  async measure<T>(
    name: string,
    fn: () => Promise<T>,
    metadata?: Record<string, unknown> | undefined,
  ): Promise<T> {
    const start = now()
    try {
      const result = await fn()
      const record: MeasurementRecord = {
        name,
        durationMs: now() - start,
        success: true,
        timestamp: Date.now(),
      }
      if (metadata !== undefined) record.metadata = metadata
      this.measurementRecords.push(record)
      return result
    } catch (err) {
      const record: MeasurementRecord = {
        name,
        durationMs: now() - start,
        success: false,
        errorMessage: err instanceof Error ? err.message : String(err),
        timestamp: Date.now(),
      }
      if (metadata !== undefined) record.metadata = metadata
      this.measurementRecords.push(record)
      throw err
    }
  }

  async trackApiCall(
    name: string,
    fetcher: () => Promise<Response>,
    metadata?: Record<string, unknown> | undefined,
  ): Promise<Response> {
    const start = now()
    try {
      const response = await fetcher()
      const record: ApiCallRecord = {
        name,
        durationMs: now() - start,
        success: response.ok,
        status: response.status,
        statusText: response.statusText,
        timestamp: Date.now(),
      }
      if (response.url) record.url = response.url
      if (metadata !== undefined) record.metadata = metadata
      this.apiCallRecords.push(record)
      return response
    } catch (err) {
      const record: ApiCallRecord = {
        name,
        durationMs: now() - start,
        success: false,
        errorMessage: err instanceof Error ? err.message : String(err),
        timestamp: Date.now(),
      }
      if (metadata !== undefined) record.metadata = metadata
      this.apiCallRecords.push(record)
      throw err
    }
  }

  recordComponentRender(
    name: string,
    durationMs: number,
    metadata?: Record<string, unknown> | undefined,
  ): void {
    const record: ComponentRenderRecord = {
      name,
      durationMs,
      timestamp: Date.now(),
    }
    if (metadata !== undefined) record.metadata = metadata
    this.componentRenderRecords.push(record)
  }

  generateReport(): PerformanceReport {
    return generateReport({
      config: this.config,
      vitals: this.webVitals.getVitals(),
      navigation: this.navigation,
      apiCalls: this.apiCallRecords,
      measurements: this.measurementRecords,
      componentRenders: this.componentRenderRecords,
      resources: this.resources.getRecords(),
      longTasks: this.longTasks.getRecords(),
    })
  }

  reset(): void {
    this.apiCallRecords = []
    this.measurementRecords = []
    this.componentRenderRecords = []
    this.navigation = undefined
    this.webVitals.reset()
    this.resources.reset()
    this.longTasks.reset()
    this.running = false
  }
}

export function createPerformanceReviewer(config: PerformanceReviewerConfig): PerformanceReviewer {
  return new PerformanceReviewer(config)
}
