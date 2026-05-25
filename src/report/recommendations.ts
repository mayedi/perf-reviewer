import type { PerformanceReport, PerformanceThresholds } from '../types'

type RecommendationInput = Pick<
  PerformanceReport,
  'webVitals' | 'apiCalls' | 'measurements' | 'components' | 'resources' | 'longTasks'
>

export function generateRecommendations(
  data: RecommendationInput,
  thresholds: PerformanceThresholds,
): string[] {
  const recs: string[] = []
  const { webVitals, apiCalls, measurements, components, longTasks, resources } = data

  if (webVitals.lcp && webVitals.lcp.rating !== 'good') {
    recs.push(
      'Largest Contentful Paint is slower than recommended. Inspect large images, render-blocking resources, and slow initial API calls.',
    )
  }

  if (webVitals.inp && webVitals.inp.rating !== 'good') {
    recs.push(
      'Interaction to Next Paint needs improvement. Consider reducing JavaScript execution time and deferring non-critical work.',
    )
  }

  if (webVitals.cls && webVitals.cls.rating !== 'good') {
    recs.push(
      'Cumulative Layout Shift is outside the good range. Check for images without size attributes, dynamically injected content, and web fonts causing layout shifts.',
    )
  }

  if (webVitals.ttfb && webVitals.ttfb.rating !== 'good') {
    recs.push(
      'Time to First Byte is slow. This may indicate slow server response times, poor caching, or heavy backend processing.',
    )
  }

  if (webVitals.fcp && webVitals.fcp.rating !== 'good') {
    recs.push(
      'First Contentful Paint is slow. Consider reducing render-blocking resources and improving server response time.',
    )
  }

  const totalSlowApi = apiCalls.slow + apiCalls.verySlow
  if (totalSlowApi > 0) {
    recs.push(
      `${totalSlowApi} API call${totalSlowApi !== 1 ? 's' : ''} took longer than ${thresholds.slowApiCallMs}ms. Inspect backend latency, payload size, and waterfall dependencies.`,
    )
  }

  if (apiCalls.failed > 0) {
    recs.push(
      `${apiCalls.failed} API call${apiCalls.failed !== 1 ? 's' : ''} failed. Review network errors and user-facing fallback states.`,
    )
  }

  const totalSlowMeasure = measurements.slow + measurements.verySlow
  if (totalSlowMeasure > 0) {
    recs.push(
      `${totalSlowMeasure} manual measurement${totalSlowMeasure !== 1 ? 's' : ''} exceeded slow thresholds. Consider profiling these sections for optimization opportunities.`,
    )
  }

  if (longTasks.totalTracked > 0) {
    recs.push(
      'Long tasks were detected on the main thread. Consider splitting expensive synchronous JavaScript work using techniques like scheduler.postTask() or setTimeout chunking.',
    )
  }

  const totalSlowComponents = components.slow + components.verySlow
  if (totalSlowComponents > 0) {
    const exampleNames = [
      ...new Set(components.slowest.slice(0, 3).map((c) => c.name)),
    ]
    const nameHint = exampleNames.length > 0 ? ` (e.g. ${exampleNames.join(', ')})` : ''
    recs.push(
      `${totalSlowComponents} component render${totalSlowComponents !== 1 ? 's' : ''} exceeded slow thresholds${nameHint}. Check expensive calculations, unstable props, or unnecessary re-renders.`,
    )
  }

  if (resources.verySlow > 0) {
    recs.push(
      'Several resources loaded slowly. Review image sizes, caching headers, compression, and third-party scripts.',
    )
  }

  return recs
}
