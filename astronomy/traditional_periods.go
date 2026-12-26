package astronomy

import (
	"context"
	"time"

	"github.com/naren-m/panchangam/observability"
	"go.opentelemetry.io/otel/attribute"
	"go.opentelemetry.io/otel/trace"
)

// calculateRahuKalam calculates Rahu Kalam based on the day of the week
// Rahu Kalam is considered inauspicious and varies by day of the week
func calculateRahuKalam(ctx context.Context, sunrise, sunset time.Time, date time.Time) *TimePeriod {
	observer := observability.Observer()
	_, span := observer.CreateSpan(ctx, "calculateRahuKalam")
	defer span.End()

	dayOfWeek := date.Weekday()
	span.SetAttributes(attribute.String("day_of_week", dayOfWeek.String()))

	// Calculate day length and divide into 8 parts
	dayLength := sunset.Sub(sunrise)
	partDuration := dayLength / 8

	span.SetAttributes(
		attribute.Float64("day_length_hours", dayLength.Hours()),
		attribute.Float64("part_duration_minutes", partDuration.Minutes()),
	)

	// Part (1-8) from the shared traditional weekday table. For a 6:00 sunrise and
	// 18:00 sunset each part is 90 minutes, so part N starts at 6:00 + (N-1)*1:30.
	rahuPart := InauspiciousPart(RahuKalamKind, dayOfWeek)

	// Calculate start and end times
	start := sunrise.Add(time.Duration(rahuPart-1) * partDuration)
	end := sunrise.Add(time.Duration(rahuPart) * partDuration)

	span.SetAttributes(
		attribute.Int("rahu_part", rahuPart),
		attribute.String("start_time", start.Format("15:04:05")),
		attribute.String("end_time", end.Format("15:04:05")),
	)

	result := &TimePeriod{
		Start:       start,
		End:         end,
		Duration:    int(partDuration.Minutes()),
		Description: "Rahu Kalam - Inauspicious period ruled by Rahu",
		Auspicious:  false,
	}

	span.AddEvent("Rahu Kalam calculated", trace.WithAttributes(
		attribute.String("time_period", start.Format("15:04:05")+" - "+end.Format("15:04:05")),
		attribute.Int("duration_minutes", result.Duration),
	))

	return result
}

// calculateYamagandam calculates Yamagandam based on the day of the week
// Yamagandam is another inauspicious period
func calculateYamagandam(ctx context.Context, sunrise, sunset time.Time, date time.Time) *TimePeriod {
	observer := observability.Observer()
	_, span := observer.CreateSpan(ctx, "calculateYamagandam")
	defer span.End()

	dayOfWeek := date.Weekday()
	span.SetAttributes(attribute.String("day_of_week", dayOfWeek.String()))

	// Calculate day length and divide into 8 parts
	dayLength := sunset.Sub(sunrise)
	partDuration := dayLength / 8

	// Part (1-8) from the shared traditional weekday table. For a 6:00 sunrise and
	// 18:00 sunset each part is 90 minutes, so part N starts at 6:00 + (N-1)*1:30.
	yamaPart := InauspiciousPart(YamagandamKind, dayOfWeek)

	// Calculate start and end times
	start := sunrise.Add(time.Duration(yamaPart-1) * partDuration)
	end := sunrise.Add(time.Duration(yamaPart) * partDuration)

	span.SetAttributes(
		attribute.Int("yama_part", yamaPart),
		attribute.String("start_time", start.Format("15:04:05")),
		attribute.String("end_time", end.Format("15:04:05")),
	)

	result := &TimePeriod{
		Start:       start,
		End:         end,
		Duration:    int(partDuration.Minutes()),
		Description: "Yamagandam - Inauspicious period ruled by Yama",
		Auspicious:  false,
	}

	span.AddEvent("Yamagandam calculated", trace.WithAttributes(
		attribute.String("time_period", start.Format("15:04:05")+" - "+end.Format("15:04:05")),
		attribute.Int("duration_minutes", result.Duration),
	))

	return result
}

// calculateGulikaKalam calculates Gulika Kalam based on the day of the week
// Gulika Kalam is also considered inauspicious
func calculateGulikaKalam(ctx context.Context, sunrise, sunset time.Time, date time.Time) *TimePeriod {
	observer := observability.Observer()
	_, span := observer.CreateSpan(ctx, "calculateGulikaKalam")
	defer span.End()

	dayOfWeek := date.Weekday()
	span.SetAttributes(attribute.String("day_of_week", dayOfWeek.String()))

	// Calculate day length and divide into 8 parts
	dayLength := sunset.Sub(sunrise)
	partDuration := dayLength / 8

	// Part (1-8) from the shared traditional weekday table. For a 6:00 sunrise and
	// 18:00 sunset each part is 90 minutes, so part N starts at 6:00 + (N-1)*1:30.
	gulikaPart := InauspiciousPart(GulikaKalamKind, dayOfWeek)

	// Calculate start and end times
	start := sunrise.Add(time.Duration(gulikaPart-1) * partDuration)
	end := sunrise.Add(time.Duration(gulikaPart) * partDuration)

	span.SetAttributes(
		attribute.Int("gulika_part", gulikaPart),
		attribute.String("start_time", start.Format("15:04:05")),
		attribute.String("end_time", end.Format("15:04:05")),
	)

	result := &TimePeriod{
		Start:       start,
		End:         end,
		Duration:    int(partDuration.Minutes()),
		Description: "Gulika Kalam - Inauspicious period ruled by Gulika",
		Auspicious:  false,
	}

	span.AddEvent("Gulika Kalam calculated", trace.WithAttributes(
		attribute.String("time_period", start.Format("15:04:05")+" - "+end.Format("15:04:05")),
		attribute.Int("duration_minutes", result.Duration),
	))

	return result
}

// calculateAbhijitMuhurta returns Abhijit Muhurta, the 8th of the 15 day
// muhurtas. Start and end come from the same split as CalculateMuhurtas, so
// its length follows the day length and there is one source for both.
func calculateAbhijitMuhurta(ctx context.Context, sunrise, sunset time.Time) *TimePeriod {
	observer := observability.Observer()
	_, span := observer.CreateSpan(ctx, "calculateAbhijitMuhurta")
	defer span.End()

	// The night half is not needed here, so sunset stands in for the next sunrise.
	m := SplitMuhurtas(sunrise, sunset, sunset)[AbhijitMuhurtaNumber-1]
	duration := m.End.Sub(m.Start)

	span.SetAttributes(
		attribute.Float64("day_length_hours", sunset.Sub(sunrise).Hours()),
		attribute.Float64("duration_minutes", duration.Minutes()),
		attribute.String("start_time", m.Start.Format("15:04:05")),
		attribute.String("end_time", m.End.Format("15:04:05")),
	)

	result := &TimePeriod{
		Start:       m.Start,
		End:         m.End,
		Duration:    int(duration.Minutes()),
		Description: "Abhijit Muhurta - Most auspicious period of the day",
		Auspicious:  true,
	}

	span.AddEvent("Abhijit Muhurta calculated", trace.WithAttributes(
		attribute.String("time_period", m.Start.Format("15:04:05")+" - "+m.End.Format("15:04:05")),
		attribute.Int("duration_minutes", result.Duration),
	))

	return result
}
