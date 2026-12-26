package astronomy

import (
	"context"
	"time"

	"github.com/naren-m/panchangam/observability"
	"go.opentelemetry.io/otel/attribute"
	"go.opentelemetry.io/otel/trace"
)

// MuhurtasPerHalf is the number of muhurtas in the day (sunrise to sunset)
// and in the night (sunset to the next sunrise).
const MuhurtasPerHalf = 15

// AbhijitMuhurtaNumber is the position of Abhijit among the day muhurtas.
const AbhijitMuhurtaNumber = 8

// muhurtaNames lists the 30 muhurtas: 15 of the day, then 15 of the night.
//
// SOURCE NOT VERIFIED. This is the list as commonly reproduced in secondary
// references on the muhurta (day: Rudra, Ahi, Mitra, Pitri, Vasu, Vara,
// Vishvedeva, Abhijit/Vidhi, Satamukhi, Puruhuta, Vahini, Naktanakara, Varuna,
// Aryaman, Bhaga; night: Girisha, Ajapada, Ahirbudhnya, Pushya, Ashvini, Yama,
// Agni, Vidhatri, Chanda, Aditi, Jiva, Vishnu, Yumigadyuti, Brahma, Samudra).
// It was written from memory, and no author, title, verse or page was checked
// against it. Do not read this as a citation. Names and spellings vary between
// texts; replace this list once it is checked against a published edition.
// What was fixed against the earlier list: every name is now unique ("Vasu"
// appeared twice before).
var muhurtaNames = [2 * MuhurtasPerHalf]string{
	"Rudra", "Ahi", "Mitra", "Pitri", "Vasu", "Vara", "Vishvedeva", "Abhijit",
	"Satamukhi", "Puruhuta", "Vahini", "Naktanakara", "Varuna", "Aryaman", "Bhaga",
	"Girisha", "Ajapada", "Ahirbudhnya", "Pushya", "Ashvini", "Yama", "Agni", "Vidhatri",
	"Chanda", "Aditi", "Jiva", "Vishnu", "Yumigadyuti", "Brahma", "Samudra",
}

// Muhurta is one of the 30 divisions of the day. Number runs 1-30: 1-15 are
// the day muhurtas and 16-30 the night muhurtas.
type Muhurta struct {
	Number int
	Name   string
	Night  bool
	Start  time.Time
	End    time.Time
}

// SplitMuhurtas divides sunrise to sunset into 15 equal muhurtas and sunset to
// nextSunrise into 15 equal muhurtas. Boundaries are computed from the span
// start, so consecutive muhurtas share an exact instant.
func SplitMuhurtas(sunrise, sunset, nextSunrise time.Time) []Muhurta {
	out := make([]Muhurta, 0, 2*MuhurtasPerHalf)
	for half, span := range [2][2]time.Time{{sunrise, sunset}, {sunset, nextSunrise}} {
		length := span[1].Sub(span[0])
		for i := 0; i < MuhurtasPerHalf; i++ {
			n := half*MuhurtasPerHalf + i
			out = append(out, Muhurta{
				Number: n + 1,
				Name:   muhurtaNames[n],
				Night:  half == 1,
				Start:  span[0].Add(length * time.Duration(i) / MuhurtasPerHalf),
				End:    span[0].Add(length * time.Duration(i+1) / MuhurtasPerHalf),
			})
		}
	}
	return out
}

// CalculateMuhurtas returns the 30 muhurtas of the day starting at sunrise on date.
func CalculateMuhurtas(loc Location, date time.Time) ([]Muhurta, error) {
	return CalculateMuhurtasWithContext(context.Background(), loc, date)
}

// CalculateMuhurtasWithContext is CalculateMuhurtas with OpenTelemetry tracing.
// The night ends at the next day's sunrise.
func CalculateMuhurtasWithContext(ctx context.Context, loc Location, date time.Time) ([]Muhurta, error) {
	observer := observability.Observer()
	ctx, span := observer.CreateSpan(ctx, "CalculateMuhurtas")
	defer span.End()

	span.SetAttributes(
		attribute.Float64("location.latitude", loc.Latitude),
		attribute.Float64("location.longitude", loc.Longitude),
		attribute.String("date", date.Format("2006-01-02")),
	)

	sunTimes, err := CalculateSunTimesWithContext(ctx, loc, date)
	if err != nil {
		span.RecordError(err)
		return nil, err
	}
	nextSunTimes, err := CalculateSunTimesWithContext(ctx, loc, date.AddDate(0, 0, 1))
	if err != nil {
		span.RecordError(err)
		return nil, err
	}

	muhurtas := SplitMuhurtas(sunTimes.Sunrise, sunTimes.Sunset, nextSunTimes.Sunrise)

	span.SetAttributes(
		attribute.Int("total_muhurtas", len(muhurtas)),
		attribute.Float64("day_muhurta_minutes", muhurtas[0].End.Sub(muhurtas[0].Start).Minutes()),
		attribute.Float64("night_muhurta_minutes", muhurtas[MuhurtasPerHalf].End.Sub(muhurtas[MuhurtasPerHalf].Start).Minutes()),
	)
	span.AddEvent("All muhurtas calculated", trace.WithAttributes(
		attribute.Int("total_muhurtas", len(muhurtas)),
	))
	return muhurtas, nil
}
