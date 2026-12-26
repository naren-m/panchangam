package astronomy

import (
	"context"
	"math"
	"time"

	"go.opentelemetry.io/otel/attribute"
	"go.opentelemetry.io/otel/trace"
)

func estimateTithiTimes(tithiFloat float64, referenceDate time.Time) (startTime, endTime time.Time) {
	tithiProgress := tithiFloat - math.Floor(tithiFloat)
	avgTithiDuration := time.Duration(24.79 * float64(time.Hour))
	timeIntoTithi := time.Duration(tithiProgress * float64(avgTithiDuration))

	startTime = referenceDate.Add(-timeIntoTithi)
	endTime = startTime.Add(avgTithiDuration)
	return startTime, endTime
}

func (tc *TithiCalculator) calculateTithiTimes(ctx context.Context, tithiNumber int, referenceDate time.Time) (startTime, endTime time.Time, err error) {
	ctx, span := tc.observer.CreateSpan(ctx, "TithiCalculator.calculateTithiTimes")
	defer span.End()

	span.SetAttributes(
		attribute.Int("tithi_number", tithiNumber),
		attribute.String("reference_date", referenceDate.Format("2006-01-02")),
	)

	startTime, endTime, err = tithiSpec.bounds(ctx, tc.ephemerisManager, referenceDate, tithiNumber-1)
	if err != nil {
		return time.Time{}, time.Time{}, err
	}

	span.SetAttributes(
		attribute.String("calculated_start_time", startTime.Format("2006-01-02 15:04:05")),
		attribute.String("calculated_end_time", endTime.Format("2006-01-02 15:04:05")),
	)

	span.AddEvent("Tithi times calculated", trace.WithAttributes(
		attribute.String("start_time", startTime.Format("15:04:05")),
		attribute.String("end_time", endTime.Format("15:04:05")),
		attribute.Float64("duration_hours", endTime.Sub(startTime).Hours()),
	))

	return startTime, endTime, nil
}
