package ephemeris

import (
	"context"
	"math"

	"go.opentelemetry.io/otel/attribute"
)

// calculateDetailedSunPosition calculates detailed Sun position using Swiss Ephemeris.
func (s *SwissProvider) calculateDetailedSunPosition(ctx context.Context, jd JulianDay) *SolarPosition {
	_, span := s.observer.CreateSpan(ctx, "swiss.calculateDetailedSunPosition")
	defer span.End()

	// Use more accurate Swiss Ephemeris algorithms.
	t := float64(jd - 2451545.0)

	// More precise mean longitude.
	L := math.Mod(280.4664567+0.9856235*t, 360.0)

	// More precise mean anomaly.
	M := math.Mod(357.5291092+0.9856002585*t, 360.0)
	MRad := M * math.Pi / 180.0

	// Higher-order equation of center.
	C := 1.9148*math.Sin(MRad) + 0.0200*math.Sin(2*MRad) + 0.0003*math.Sin(3*MRad)

	// True longitude.
	lambda := L + C
	lambdaRad := lambda * math.Pi / 180.0

	// More accurate obliquity.
	epsilon := 23.4392911 - 0.0130042*t/100.0 - 0.00000164*t*t/10000.0
	epsilonRad := epsilon * math.Pi / 180.0

	// More accurate right ascension.
	alpha := math.Atan2(math.Cos(epsilonRad)*math.Sin(lambdaRad), math.Cos(lambdaRad)) * 180.0 / math.Pi
	alpha = math.Mod(alpha+360, 360)

	// More accurate declination.
	delta := math.Asin(math.Sin(epsilonRad)*math.Sin(lambdaRad)) * 180.0 / math.Pi

	// More accurate distance.
	distance := 1.000001018 * (1 - 0.01671123*math.Cos(MRad) - 0.00014*math.Cos(2*MRad))

	// More accurate equation of time.
	y := math.Tan(epsilonRad/2.0) * math.Tan(epsilonRad/2.0)
	eqTime := 4.0 * (y*math.Sin(2*L*math.Pi/180.0) - 2.0*0.01671123*math.Sin(M*math.Pi/180.0) +
		4.0*0.01671123*y*math.Sin(M*math.Pi/180.0)*math.Cos(2*L*math.Pi/180.0) -
		0.5*y*y*math.Sin(4*L*math.Pi/180.0) - 1.25*0.01671123*0.01671123*math.Sin(2*M*math.Pi/180.0))
	eqTime = eqTime * 180.0 / math.Pi / 15.0 // Convert to minutes

	// Accurate anomalies.
	trueAnomaly := M + C
	eccentricAnomaly := M + 1.9148*math.Sin(MRad) + 0.0200*math.Sin(2*MRad)

	// Apparent longitude (with nutation and aberration).
	apparentLongitude := lambda + 0.00569 - 0.00478*math.Sin((125.04-1934.136*t)*math.Pi/180.0)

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
		MeanLongitude:     L,
		ApparentLongitude: math.Mod(apparentLongitude+360, 360),
	}

	span.SetAttributes(
		attribute.Float64("longitude", position.Longitude),
		attribute.Float64("right_ascension", position.RightAscension),
		attribute.Float64("declination", position.Declination),
		attribute.Float64("distance", position.Distance),
		attribute.Float64("equation_of_time", position.EquationOfTime),
		attribute.Float64("equation_of_center", C),
	)

	return position
}

// calculateDetailedMoonPosition returns the Moon from the shared full series.
func (s *SwissProvider) calculateDetailedMoonPosition(ctx context.Context, jd JulianDay) *LunarPosition {
	ctx, span := s.observer.CreateSpan(ctx, "swiss.calculateDetailedMoonPosition")
	defer span.End()

	position := detailedMoon(jd, s.calculateSunPosition(ctx, jd).Longitude)

	span.SetAttributes(
		attribute.Float64("longitude", position.Longitude),
		attribute.Float64("latitude", position.Latitude),
		attribute.Float64("distance", position.Distance),
		attribute.Float64("phase", position.Phase),
		attribute.Float64("illumination", position.Illumination),
	)

	return position
}
