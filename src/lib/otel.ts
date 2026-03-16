import { SpanStatusCode, trace } from '@opentelemetry/api'

/**
 * Helper function to retrieve the currently active span from the OpenTelemetry context.
 * Useful for attaching additional information to the current trace.
 */
function getSpan() {
  const span = trace.getActiveSpan()
  return span
}

/**
 * Records a "wide event" with arbitrary attributes to the current span.
 * This allows adding high-cardinality data or domain-specific context
 * to the trace without starting a new child span.
 *
 * @param attributes - Key-value pairs of attributes to add to the span
 */
export function recordWideEvent(attributes: Record<string, any>) {
  const span = getSpan()
  if (!span) return

  span.setAttributes(attributes)
}

/**
 * Records an exception to the current span and sets the span status to ERROR.
 * captures the error message and stack trace if available.
 *
 * @param err - The error to record (can be an Error object or unknown)
 * @returns The trace ID associated with the error, useful for correlation
 */
export function recordError(err: unknown) {
  const span = getSpan()
  if (!span) return

  span.setStatus({
    code: SpanStatusCode.ERROR,
    message: err instanceof Error ? err.message : String(err)
  })

  span.recordException(err instanceof Error ? err : String(err))

  return span.spanContext().traceId
}
