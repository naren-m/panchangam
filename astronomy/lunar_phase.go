package astronomy

import (
	"context"
	"fmt"
	"math"
	"time"

	"github.com/naren-m/panchangam/astronomy/ephemeris"
	"github.com/naren-m/panchangam/observability"
	"go.opentelemetry.io/otel/attribute"
)

// Names by quarter of the elongation: the exact moment that opens the quarter,
// and the stretch that follows it.
var (
	moonMomentNames  = [4]string{"New Moon", "First Quarter", "Full Moon", "Last Quarter"}
	moonBetweenNames = [4]string{"Waxing Crescent", "Waxing Gibbous", "Waning Gibbous", "Waning Crescent"}
)

// CalculateLunarPhaseWithContext describes the Moon for the panchangam day from
// sunrise to nextSunrise, using the same Sun and Moon positions as the tithi.
// A day that holds the exact new, quarter or full moment takes that name. Other
// days are named from the elongation at sunrise.
func CalculateLunarPhaseWithContext(ctx context.Context, m *ephemeris.Manager, sunrise, nextSunrise time.Time) (*LunarPhase, error) {
	ctx, span := observability.Observer().CreateSpan(ctx, "CalculateLunarPhase")
	defer span.End()

	// The tithi angle is the elongation: Moon longitude minus Sun longitude.
	elongation, err := tithiSpec.angleAt(ctx, m, sunrise)
	if err != nil {
		span.RecordError(err)
		return nil, fmt.Errorf("failed to get elongation at sunrise: %w", err)
	}
	atNextSunrise, err := tithiSpec.angleAt(ctx, m, nextSunrise)
	if err != nil {
		span.RecordError(err)
		return nil, fmt.Errorf("failed to get elongation at next sunrise: %w", err)
	}

	quarter := int(elongation/90) % 4
	name := moonBetweenNames[quarter]
	if nextQuarter := int(atNextSunrise/90) % 4; nextQuarter != quarter {
		name = moonMomentNames[nextQuarter]
	}

	nextPhase, err := tithiSpec.crossing(ctx, m, sunrise, float64((quarter+1)%4)*90, true)
	if err != nil {
		span.RecordError(err)
		return nil, fmt.Errorf("failed to find the next moon phase: %w", err)
	}

	result := &LunarPhase{
		Phase:        elongation / 360,
		Illumination: (1 - math.Cos(elongation*math.Pi/180)) / 2 * 100,
		Name:         name,
		Age:          elongation / 360 * LunarSynodicMonth,
		NextPhase:    nextPhase.In(sunrise.Location()),
	}

	span.SetAttributes(
		attribute.String("sunrise", sunrise.Format(time.RFC3339)),
		attribute.Float64("elongation", elongation),
		attribute.Float64("illumination", result.Illumination),
		attribute.String("phase_name", result.Name),
		attribute.String("next_phase_time", result.NextPhase.Format(time.RFC3339)),
	)

	return result, nil
}
