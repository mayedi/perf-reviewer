export type PerformanceReviewerConfig = {
  appName: string
  environment?: string | undefined
  release?: string | undefined
  sessionId?: string | undefined
  thresholds?: Partial<PerformanceThresholds> | undefined
}

export type PerformanceThresholds = {
  slowApiCallMs: number
  verySlowApiCallMs: number

  slowMeasureMs: number
  verySlowMeasureMs: number

  slowResourceMs: number
  verySlowResourceMs: number

  longTaskMs: number

  lcpGoodMs: number
  lcpNeedsImprovementMs: number

  inpGoodMs: number
  inpNeedsImprovementMs: number

  clsGood: number
  clsNeedsImprovement: number

  ttfbGoodMs: number
  ttfbNeedsImprovementMs: number

  componentSlowRenderMs: number
  componentVerySlowRenderMs: number
}

export type NavigationTimingSummary = {
  domContentLoadedMs?: number | undefined
  loadEventMs?: number | undefined
  responseTimeMs?: number | undefined
  transferSize?: number | undefined
}

export type ResourceTimingRecord = {
  name: string
  initiatorType?: string | undefined
  durationMs: number
  transferSize?: number | undefined
}

export type LongTaskRecord = {
  name?: string | undefined
  durationMs: number
  startTime: number
}

export type ApiCallRecord = {
  name: string
  durationMs: number
  success: boolean
  status?: number | undefined
  statusText?: string | undefined
  url?: string | undefined
  method?: string | undefined
  errorMessage?: string | undefined
  metadata?: Record<string, unknown> | undefined
  timestamp: number
}

export type MeasurementRecord = {
  name: string
  durationMs: number
  success: boolean
  errorMessage?: string | undefined
  metadata?: Record<string, unknown> | undefined
  timestamp: number
}

export type ComponentRenderRecord = {
  name: string
  durationMs: number
  metadata?: Record<string, unknown> | undefined
  timestamp: number
}

export type MetricReview = {
  value: number
  rating: 'good' | 'needs-improvement' | 'poor'
  description: string
}

export type PerformanceReport = {
  appName: string
  environment?: string | undefined
  release?: string | undefined
  sessionId: string
  generatedAt: number

  score: number
  rating: 'good' | 'needs-improvement' | 'poor'

  summary: string[]

  webVitals: {
    cls?: MetricReview | undefined
    lcp?: MetricReview | undefined
    inp?: MetricReview | undefined
    fcp?: MetricReview | undefined
    ttfb?: MetricReview | undefined
  }

  navigation?: NavigationTimingSummary | undefined

  apiCalls: {
    total: number
    failed: number
    slow: number
    verySlow: number
    averageDurationMs?: number | undefined
    slowest: ApiCallRecord[]
    failures: ApiCallRecord[]
  }

  measurements: {
    total: number
    failed: number
    slow: number
    verySlow: number
    averageDurationMs?: number | undefined
    slowest: MeasurementRecord[]
    failures: MeasurementRecord[]
  }

  components: {
    total: number
    slow: number
    verySlow: number
    slowest: ComponentRenderRecord[]
    byName: Array<{
      name: string
      renderCount: number
      averageDurationMs: number
      maxDurationMs: number
    }>
  }

  resources: {
    totalTracked: number
    slow: number
    verySlow: number
    slowest: ResourceTimingRecord[]
  }

  longTasks: {
    totalTracked: number
    slowest: LongTaskRecord[]
  }

  recommendations: string[]
}
