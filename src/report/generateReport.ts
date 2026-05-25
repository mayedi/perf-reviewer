import type {
  ApiCallRecord,
  ComponentRenderRecord,
  LongTaskRecord,
  MeasurementRecord,
  MetricReview,
  NavigationTimingSummary,
  PerformanceReport,
  PerformanceThresholds,
  ResourceTimingRecord,
} from '../types'
import type { WebVitalName } from '../collectors/webVitalsCollector'
import { safeAverage } from '../utils/safeAverage'
import { sortByDuration } from '../utils/sortByDuration'
import { calculateScore, scoreToRating } from './score'
import { generateRecommendations } from './recommendations'

export type ReportInput = {
  config: {
    appName: string
    environment?: string | undefined
    release?: string | undefined
    sessionId: string
    thresholds: PerformanceThresholds
  }
  vitals: ReadonlyMap<WebVitalName, number>
  navigation?: NavigationTimingSummary | undefined
  apiCalls: ApiCallRecord[]
  measurements: MeasurementRecord[]
  componentRenders: ComponentRenderRecord[]
  resources: ResourceTimingRecord[]
  longTasks: LongTaskRecord[]
}

type VitalRatingConfig = {
  goodThreshold: number
  poorThreshold: number
  label: string
  unit: string
  decimals: number
}

const VITAL_CONFIGS: Record<WebVitalName, VitalRatingConfig> = {
  LCP: { goodThreshold: 2500, poorThreshold: 4000, label: 'Largest Contentful Paint', unit: 'ms', decimals: 0 },
  INP: { goodThreshold: 200, poorThreshold: 500, label: 'Interaction to Next Paint', unit: 'ms', decimals: 0 },
  CLS: { goodThreshold: 0.1, poorThreshold: 0.25, label: 'Cumulative Layout Shift', unit: '', decimals: 3 },
  TTFB: { goodThreshold: 800, poorThreshold: 1800, label: 'Time to First Byte', unit: 'ms', decimals: 0 },
  FCP: { goodThreshold: 1800, poorThreshold: 3000, label: 'First Contentful Paint', unit: 'ms', decimals: 0 },
}

function overrideVitalThresholds(
  configs: Record<WebVitalName, VitalRatingConfig>,
  t: PerformanceThresholds,
): Record<WebVitalName, VitalRatingConfig> {
  return {
    ...configs,
    LCP: { ...configs.LCP, goodThreshold: t.lcpGoodMs, poorThreshold: t.lcpNeedsImprovementMs },
    INP: { ...configs.INP, goodThreshold: t.inpGoodMs, poorThreshold: t.inpNeedsImprovementMs },
    CLS: { ...configs.CLS, goodThreshold: t.clsGood, poorThreshold: t.clsNeedsImprovement },
    TTFB: { ...configs.TTFB, goodThreshold: t.ttfbGoodMs, poorThreshold: t.ttfbNeedsImprovementMs },
  }
}

function rateVital(name: WebVitalName, value: number, configs: Record<WebVitalName, VitalRatingConfig>): MetricReview {
  const cfg = configs[name]
  const rating: 'good' | 'needs-improvement' | 'poor' =
    value < cfg.goodThreshold ? 'good' : value < cfg.poorThreshold ? 'needs-improvement' : 'poor'

  const formatted = value.toFixed(cfg.decimals)
  const valueLabel = cfg.unit ? `${formatted}${cfg.unit}` : formatted
  const ratingLabel = rating === 'needs-improvement' ? 'needs improvement' : rating

  return {
    value,
    rating,
    description: `${cfg.label}: ${valueLabel} (${ratingLabel}).`,
  }
}

export function generateReport(input: ReportInput): PerformanceReport {
  const { config, vitals, navigation, apiCalls, measurements, componentRenders, resources, longTasks } = input
  const { thresholds } = config

  const vitalConfigs = overrideVitalThresholds(VITAL_CONFIGS, thresholds)

  const webVitals: PerformanceReport['webVitals'] = {}
  const vitalNames: WebVitalName[] = ['LCP', 'INP', 'CLS', 'TTFB', 'FCP']
  for (const name of vitalNames) {
    const value = vitals.get(name)
    if (value !== undefined) {
      const review = rateVital(name, value, vitalConfigs)
      if (name === 'CLS') webVitals.cls = review
      else if (name === 'LCP') webVitals.lcp = review
      else if (name === 'INP') webVitals.inp = review
      else if (name === 'FCP') webVitals.fcp = review
      else if (name === 'TTFB') webVitals.ttfb = review
    }
  }

  // API calls
  const failedApiCalls = apiCalls.filter((c) => !c.success)
  const slowApiCalls = apiCalls.filter(
    (c) => c.durationMs >= thresholds.slowApiCallMs && c.durationMs < thresholds.verySlowApiCallMs,
  )
  const verySlowApiCalls = apiCalls.filter((c) => c.durationMs >= thresholds.verySlowApiCallMs)

  const apiCallsReport: PerformanceReport['apiCalls'] = {
    total: apiCalls.length,
    failed: failedApiCalls.length,
    slow: slowApiCalls.length,
    verySlow: verySlowApiCalls.length,
    slowest: sortByDuration(apiCalls).slice(0, 5),
    failures: failedApiCalls,
  }
  const avgApi = safeAverage(apiCalls.map((c) => c.durationMs))
  if (avgApi !== undefined) apiCallsReport.averageDurationMs = avgApi

  // Measurements
  const failedMeasurements = measurements.filter((m) => !m.success)
  const slowMeasurements = measurements.filter(
    (m) => m.durationMs >= thresholds.slowMeasureMs && m.durationMs < thresholds.verySlowMeasureMs,
  )
  const verySlowMeasurements = measurements.filter((m) => m.durationMs >= thresholds.verySlowMeasureMs)

  const measurementsReport: PerformanceReport['measurements'] = {
    total: measurements.length,
    failed: failedMeasurements.length,
    slow: slowMeasurements.length,
    verySlow: verySlowMeasurements.length,
    slowest: sortByDuration(measurements).slice(0, 5),
    failures: failedMeasurements,
  }
  const avgMeasure = safeAverage(measurements.map((m) => m.durationMs))
  if (avgMeasure !== undefined) measurementsReport.averageDurationMs = avgMeasure

  // Components
  const slowComponents = componentRenders.filter(
    (r) =>
      r.durationMs >= thresholds.componentSlowRenderMs &&
      r.durationMs < thresholds.componentVerySlowRenderMs,
  )
  const verySlowComponents = componentRenders.filter(
    (r) => r.durationMs >= thresholds.componentVerySlowRenderMs,
  )

  const byNameMap = new Map<string, ComponentRenderRecord[]>()
  for (const render of componentRenders) {
    const existing = byNameMap.get(render.name) ?? []
    existing.push(render)
    byNameMap.set(render.name, existing)
  }
  const byName = [...byNameMap.entries()].map(([name, renders]) => ({
    name,
    renderCount: renders.length,
    averageDurationMs: safeAverage(renders.map((r) => r.durationMs)) ?? 0,
    maxDurationMs: Math.max(...renders.map((r) => r.durationMs)),
  }))

  const componentsReport: PerformanceReport['components'] = {
    total: componentRenders.length,
    slow: slowComponents.length,
    verySlow: verySlowComponents.length,
    slowest: sortByDuration(componentRenders).slice(0, 5),
    byName,
  }

  // Resources
  const slowResources = resources.filter(
    (r) => r.durationMs >= thresholds.slowResourceMs && r.durationMs < thresholds.verySlowResourceMs,
  )
  const verySlowResources = resources.filter((r) => r.durationMs >= thresholds.verySlowResourceMs)

  const resourcesReport: PerformanceReport['resources'] = {
    totalTracked: resources.length,
    slow: slowResources.length,
    verySlow: verySlowResources.length,
    slowest: resources,
  }

  // Long tasks
  const longTasksReport: PerformanceReport['longTasks'] = {
    totalTracked: longTasks.length,
    slowest: longTasks,
  }

  const score = calculateScore({
    webVitals,
    apiCalls: { failed: failedApiCalls.length, slow: slowApiCalls.length, verySlow: verySlowApiCalls.length },
    measurements: { failed: failedMeasurements.length, slow: slowMeasurements.length, verySlow: verySlowMeasurements.length },
    components: { slow: slowComponents.length, verySlow: verySlowComponents.length },
    longTasks: { totalTracked: longTasks.length },
    resources: { verySlow: verySlowResources.length },
  })
  const rating = scoreToRating(score)

  const partialReport = {
    webVitals,
    apiCalls: apiCallsReport,
    measurements: measurementsReport,
    components: componentsReport,
    resources: resourcesReport,
    longTasks: longTasksReport,
  }

  const recommendations = generateRecommendations(partialReport, thresholds)

  const summary = buildSummary({
    score,
    rating,
    webVitals,
    apiCallsReport,
    measurementsReport,
    longTasksReport,
  })

  const report: PerformanceReport = {
    appName: config.appName,
    sessionId: config.sessionId,
    generatedAt: Date.now(),
    score,
    rating,
    summary,
    webVitals,
    apiCalls: apiCallsReport,
    measurements: measurementsReport,
    components: componentsReport,
    resources: resourcesReport,
    longTasks: longTasksReport,
    recommendations,
  }

  if (config.environment !== undefined) report.environment = config.environment
  if (config.release !== undefined) report.release = config.release
  if (navigation !== undefined) report.navigation = navigation

  return report
}

type SummaryInput = {
  score: number
  rating: 'good' | 'needs-improvement' | 'poor'
  webVitals: PerformanceReport['webVitals']
  apiCallsReport: PerformanceReport['apiCalls']
  measurementsReport: PerformanceReport['measurements']
  longTasksReport: PerformanceReport['longTasks']
}

function buildSummary(input: SummaryInput): string[] {
  const lines: string[] = []
  const { score, rating, webVitals, apiCallsReport, measurementsReport, longTasksReport } = input

  const ratingLabel = rating === 'needs-improvement' ? 'needs improvement' : rating
  lines.push(`Performance score: ${score}/100 (${ratingLabel}).`)

  const vitalParts: string[] = []
  if (webVitals.lcp) vitalParts.push(`LCP ${webVitals.lcp.value.toFixed(0)}ms`)
  if (webVitals.inp) vitalParts.push(`INP ${webVitals.inp.value.toFixed(0)}ms`)
  if (webVitals.cls) vitalParts.push(`CLS ${webVitals.cls.value.toFixed(3)}`)
  if (webVitals.ttfb) vitalParts.push(`TTFB ${webVitals.ttfb.value.toFixed(0)}ms`)
  if (webVitals.fcp) vitalParts.push(`FCP ${webVitals.fcp.value.toFixed(0)}ms`)

  if (vitalParts.length > 0) {
    lines.push(`Web Vitals: ${vitalParts.join(', ')}.`)
  } else {
    lines.push('No Web Vitals data collected yet.')
  }

  if (apiCallsReport.total > 0) {
    const parts = [`${apiCallsReport.total} API call${apiCallsReport.total !== 1 ? 's' : ''} tracked`]
    if (apiCallsReport.failed > 0) parts.push(`${apiCallsReport.failed} failed`)
    if (apiCallsReport.slow + apiCallsReport.verySlow > 0)
      parts.push(`${apiCallsReport.slow + apiCallsReport.verySlow} slow`)
    lines.push(`${parts.join(', ')}.`)
  }

  if (measurementsReport.total > 0) {
    lines.push(
      `${measurementsReport.total} manual measurement${measurementsReport.total !== 1 ? 's' : ''} recorded.`,
    )
  }

  if (longTasksReport.totalTracked > 0) {
    lines.push(`${longTasksReport.totalTracked} long task${longTasksReport.totalTracked !== 1 ? 's' : ''} detected.`)
  }

  return lines
}
