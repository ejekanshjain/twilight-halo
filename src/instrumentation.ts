import { SpanStatusCode } from '@opentelemetry/api'
import {
  ConsoleSpanExporter,
  ReadableSpan,
  SimpleSpanProcessor
} from '@opentelemetry/sdk-trace-base'
import { registerOTel } from '@vercel/otel'

/**
 * A custom SpanProcessor that implements smart sampling logic to reduce telemetry noise.
 * Instead of exporting every span or a random percentage, it ensures:
 * 1. All errors are captured
 * 2. All slow requests (>5s) are captured
 * 3. Only a sample of other successful requests is captured
 */
class SmartSamplingSpanProcessor extends SimpleSpanProcessor {
  /**
   * Called when a span ends. Evaluates whether the span should be exported based on its properties.
   *
   * @param span - The readable span that has just ended
   */
  onEnd(span: ReadableSpan): void {
    const isError = span.status.code === SpanStatusCode.ERROR
    // Check if total duration > 5000ms (5 seconds)
    // span.duration is [seconds, nanoseconds]
    const isSlow = span.duration[0] * 1000 + span.duration[1] / 1e6 > 5000
    // Random sampling: Adjust probability as needed (e.g. 0.1 for 10%)
    const isLucky = Math.random() < 0 // Currently disabled for non-essential traces

    if (isError || isSlow || isLucky) {
      super.onEnd(span)
    }
  }
}

/**
 * Registers OpenTelemetry instrumentation for the application.
 * This function should be exported as `register` from `src/instrumentation.ts`
 * to be automatically picked up by Next.js.
 */
export function register() {
  registerOTel({
    serviceName: 'twilight-halo',
    spanProcessors: [new SmartSamplingSpanProcessor(new ConsoleSpanExporter())]
  })
}
