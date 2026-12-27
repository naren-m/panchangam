package ephemeris

import (
	"context"
	"math"

	"go.opentelemetry.io/otel/attribute"
)

// calculateDetailedSunPosition calculates detailed Sun position.
func (j *JPLProvider) calculateDetailedSunPosition(ctx context.Context, jd JulianDay) *SolarPosition {
	_, span := j.observer.CreateSpan(ctx, "jpl.calculateDetailedSunPosition")
	defer span.End()

	// Days since J2000.0
	t := float64(jd - 2451545.0)

	// Mean longitude of the Sun (degrees)
	L := math.Mod(280.460+0.9856474*t, 360.0)

	// Mean anomaly of the Sun (degrees)
	M := math.Mod(357.528+0.9856003*t, 360.0)
	MRad := M * math.Pi / 180.0

	// Ecliptic longitude (degrees)
	lambda := L + 1.915*math.Sin(MRad) + 0.020*math.Sin(2*MRad)
	lambdaRad := lambda * math.Pi / 180.0

	// Obliquity of the ecliptic (degrees)
	epsilon := 23.4393 - 0.0000004*t
	epsilonRad := epsilon * math.Pi / 180.0

	// Right ascension (degrees)
	alpha := math.Atan2(math.Cos(epsilonRad)*math.Sin(lambdaRad), math.Cos(lambdaRad)) * 180.0 / math.Pi
	alpha = math.Mod(alpha+360, 360)

	// Declination (degrees)
	delta := math.Asin(math.Sin(epsilonRad)*math.Sin(lambdaRad)) * 180.0 / math.Pi

	// Distance (AU)
	distance := 1.00014 - 0.01671*math.Cos(MRad) - 0.00014*math.Cos(2*MRad)

	// Equation of time (minutes)
	eqTime := 4.0 * (L - alpha)

	// True anomaly (degrees)
	trueAnomaly := M + 1.915*math.Sin(MRad) + 0.020*math.Sin(2*MRad)

	// Eccentric anomaly (degrees)
	eccentricAnomaly := M + 1.915*math.Sin(MRad)

	// Mean longitude (degrees)
	meanLongitude := L

	// Apparent longitude (degrees) - simplified
	apparentLongitude := lambda

	position := &SolarPosition{
		JulianDay:         jd,
		Longitude:         math.Mod(lambda+360, 360),
		RightAscension:    alpha,
		Declination:       delta,
		Distance:          distance,
		EquationOfTime:    eqTime,
		MeanAnomaly:       M,
		TrueAnomaly:       trueAnomaly,
		EccentricAnomaly:  eccentricAnomaly,
		MeanLongitude:     meanLongitude,
		ApparentLongitude: apparentLongitude,
	}

	span.SetAttributes(
		attribute.Float64("longitude", position.Longitude),
		attribute.Float64("right_ascension", position.RightAscension),
		attribute.Float64("declination", position.Declination),
		attribute.Float64("distance", position.Distance),
		attribute.Float64("equation_of_time", position.EquationOfTime),
	)

	return position
}

// calculateDetailedMoonPosition returns the Moon from the shared full series.
func (j *JPLProvider) calculateDetailedMoonPosition(ctx context.Context, jd JulianDay) *LunarPosition {
	ctx, span := j.observer.CreateSpan(ctx, "jpl.calculateDetailedMoonPosition")
	defer span.End()

	position := detailedMoon(jd, j.calculateSunPosition(ctx, jd).Longitude)

	span.SetAttributes(
		attribute.Float64("longitude", position.Longitude),
		attribute.Float64("latitude", position.Latitude),
		attribute.Float64("distance", position.Distance),
		attribute.Float64("phase", position.Phase),
		attribute.Float64("illumination", position.Illumination),
	)

	return position
}
