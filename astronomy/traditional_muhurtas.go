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
// Source: Varahamihira, The Brihat Samhita, translated by N. Chidambaram Iyer
// (1884), Appendix 9, "Note on the thirty Muhurtas", taken from chapter 99.
// https://www.wisdomlib.org/hinduism/book/brihat-samhita/d/doc229363.html
// The names are the presiding deities of the muhurtas, in the order given
// there. Other texts use other names. Two points differ from the web copy:
//   - The source calls the 8th muhurta Vidhi. We name it "Abhijit", because the
//     Abhijit event uses that name.
//   - The web copy prints number 19 as "Puṣya" and number 23 as "Dhālā". We read
//     them as Pushan and Dhata; this reading is ours, not the source's.
var muhurtaNames = [2 * MuhurtasPerHalf]string{
	"Rudra", "Sarpa", "Mitra", "Pitri", "Vasu", "Vara", "Vishvedeva", "Abhijit",
	"Brahma", "Indra", "Indragni", "Daitya", "Varuna", "Aryaman", "Bhaga",
	"Ishvara", "Ajapada", "Ahirbudhnya", "Pushan", "Nasatya", "Yama", "Vahni", "Dhata",
	"Shashi", "Aditya", "Guru", "Achyuta", "Arka", "Tvashta", "Vayu",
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
//
// The last sunset before polar day can fall after midnight. The next day then has
// a placeholder sunrise at midnight, which is before that sunset. There is no night
// between them, so the night muhurtas have no length and stand at nextSunrise.
func SplitMuhurtas(sunrise, sunset, nextSunrise time.Time) []Muhurta {
	nightStart := sunset
	if nextSunrise.Before(sunset) {
		nightStart = nextSunrise
	}
	out := make([]Muhurta, 0, 2*MuhurtasPerHalf)
	for half, span := range [2][2]time.Time{{sunrise, sunset}, {nightStart, nextSunrise}} {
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
