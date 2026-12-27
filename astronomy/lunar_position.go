package astronomy

import (
	"context"

	"github.com/naren-m/panchangam/astronomy/ephemeris"
	"github.com/naren-m/panchangam/observability"
	"go.opentelemetry.io/otel/attribute"
)

// calculateLunarPositionJD calculates the moon's position for a Julian day in UT.
func calculateLunarPositionJD(ctx context.Context, jd float64) *LunarPosition {
	observer := observability.Observer()
	_, span := observer.CreateSpan(ctx, "calculateLunarPositionJD")
	defer span.End()

	span.SetAttributes(attribute.Float64("julian_day", jd))

	moon := ephemeris.ApparentMoon(ephemeris.JulianDay(jd + terrestrialTimeOffset.Hours()/24))

	span.SetAttributes(
		attribute.Float64("right_ascension", moon.RightAscension),
		attribute.Float64("declination", moon.Declination),
		attribute.Float64("distance_km", moon.Distance),
	)

	return &LunarPosition{
		RightAscension: moon.RightAscension,
		Declination:    moon.Declination,
		Distance:       moon.Distance,
	}
}
