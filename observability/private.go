package observability

import (
	"context"

	"go.opentelemetry.io/otel/attribute"
	sdktrace "go.opentelemetry.io/otel/sdk/trace"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

// publicAttributes are the only attributes that may leave the process in a trace
// or an event's log line. A request can hold somebody's birth date and place, and
// a Julian day or the Moon's longitude gives the date away too, so an attribute
// stays out until it is listed here.
var publicAttributes = map[string]bool{
	"operation": true, "operation_type": true, "calculation_type": true, "component": true,
	"success": true, "duration_ms": true, "events_count": true, "cache_hit": true,
	"provider": true, "provider_name": true, "field": true, "error_type": true,
	"attempt": true, "max_attempts": true, "log.level": true, "exception.type": true,
	"error.type": true, "error.severity": true, "error.operation": true, "error.component": true,
	"error.correlation_id": true, "error.retryable": true, "error.expected": true, "error.field": true,
	"request.id": true,
}

// publicValues keeps the entries of an event or error that may be logged.
func publicValues(values map[string]interface{}) map[string]interface{} {
	kept := make(map[string]interface{}, len(values))
	for key, value := range values {
		if publicAttributes[key] {
			kept[key] = value
		}
	}
	return kept
}

func publicOnly(attributes []attribute.KeyValue) []attribute.KeyValue {
	kept := make([]attribute.KeyValue, 0, len(attributes))
	for _, a := range attributes {
		if publicAttributes[string(a.Key)] {
			kept = append(kept, a)
		}
	}
	return kept
}

// ErrorForLog is what a log may say about an error. An InvalidArgument error tells
// the caller what was wrong with the request, often by repeating it, so the log
// gets its code only. Every other error text must hold no request data.
func ErrorForLog(err error) string {
	if s, ok := status.FromError(err); ok && s.Code() == codes.InvalidArgument {
		return s.Code().String()
	}
	return err.Error()
}

// privateExporter passes spans on with their names, times and status, and only
// the public attributes.
type privateExporter struct{ sdktrace.SpanExporter }

func (e privateExporter) ExportSpans(ctx context.Context, spans []sdktrace.ReadOnlySpan) error {
	safe := make([]sdktrace.ReadOnlySpan, len(spans))
	for i, span := range spans {
		safe[i] = privateSpan{span}
	}
	return e.SpanExporter.ExportSpans(ctx, safe)
}

type privateSpan struct{ sdktrace.ReadOnlySpan }

func (s privateSpan) Attributes() []attribute.KeyValue {
	return publicOnly(s.ReadOnlySpan.Attributes())
}

func (s privateSpan) Events() []sdktrace.Event {
	events := append([]sdktrace.Event(nil), s.ReadOnlySpan.Events()...)
	for i := range events {
		events[i].Attributes = publicOnly(events[i].Attributes)
	}
	return events
}

// Status leaves out the description: it is an error's text, which can repeat the request.
func (s privateSpan) Status() sdktrace.Status {
	return sdktrace.Status{Code: s.ReadOnlySpan.Status().Code}
}
