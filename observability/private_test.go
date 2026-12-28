package observability

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"log/slog"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"go.opentelemetry.io/otel/attribute"
	"go.opentelemetry.io/otel/codes"
	sdktrace "go.opentelemetry.io/otel/sdk/trace"
	"go.opentelemetry.io/otel/sdk/trace/tracetest"
	"go.opentelemetry.io/otel/trace"
)

func TestNoRequestDataLeavesInTracesOrEventLogs(t *testing.T) {
	const date, place, julianDay = "2014-11-13", "16.5062,80.6480", 2456974.6458
	request := map[string]interface{}{"operation": "sun_times", "date": date, "location": place, "julian_day": julianDay}

	tests := []struct {
		name   string
		record func(ctx context.Context, span trace.Span)
	}{
		{"span attributes", func(_ context.Context, span trace.Span) {
			span.SetAttributes(attribute.String("operation", "sun_times"), attribute.String("date", date),
				attribute.Float64("julian_day", julianDay))
		}},
		{"span event", func(_ context.Context, span trace.Span) {
			span.AddEvent("e", trace.WithAttributes(attribute.String("operation", "sun_times"), attribute.String("location", place)))
		}},
		{"recorded event", func(ctx context.Context, _ trace.Span) { RecordEvent(ctx, "sun_times", request) }},
		{"calculation", func(ctx context.Context, _ trace.Span) { RecordCalculationStart(ctx, "sun_times", request) }},
		{"error context", func(ctx context.Context, _ trace.Span) {
			RecordError(ctx, errors.New("failed"), ErrorContext{Severity: SeverityHigh, Operation: "sun_times", Additional: request})
		}},
		{"status text", func(_ context.Context, span trace.Span) {
			span.SetAttributes(attribute.String("operation", "sun_times"))
			span.RecordError(errors.New(date))
			span.SetStatus(codes.Error, date)
		}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			var logs bytes.Buffer
			old := slog.Default()
			slog.SetDefault(slog.New(slog.NewTextHandler(&logs, nil)))
			t.Cleanup(func() { slog.SetDefault(old) })

			exported := tracetest.NewInMemoryExporter()
			provider := sdktrace.NewTracerProvider(sdktrace.WithSyncer(privateExporter{exported}))
			ctx, span := provider.Tracer("test").Start(context.Background(), "span")
			tt.record(ctx, span)
			span.End()

			require.Len(t, exported.GetSpans(), 1)
			stub := exported.GetSpans()[0]
			out := fmt.Sprintf("%v %v %v %s", stub.Attributes, stub.Events, stub.Status, logs.String())
			assert.Contains(t, out, "sun_times", "what is not about the request stays")
			for _, secret := range []string{date, place, "16.5062", "2456974", "2.456974"} {
				assert.NotContains(t, out, secret)
			}
		})
	}
}
