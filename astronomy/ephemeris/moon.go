package ephemeris

import (
	"math"

	"github.com/soniakeys/meeus/v3/moonposition"
	"github.com/soniakeys/meeus/v3/nutation"
)

const kmPerAU = 149597870.7

// MoonCoordinates is the Moon seen from the Earth's centre, referred to the true
// equinox and ecliptic of date.
type MoonCoordinates struct {
	Longitude      float64 // degrees, 0 to 360
	Latitude       float64 // degrees
	Distance       float64 // km
	RightAscension float64 // degrees, 0 to 360
	Declination    float64 // degrees
}

// ApparentMoon is the only model of the real Moon in this app: the full series of
// Meeus, Astronomical Algorithms, chapter 47, plus nutation, which the apparent
// Sun it is compared with also includes. jd is in terrestrial time.
func ApparentMoon(jd JulianDay) MoonCoordinates {
	lambda, beta, distance := moonposition.Position(float64(jd))
	dPsi, dEpsilon := nutation.Nutation(float64(jd))
	longitude := math.Mod(lambda.Deg()+dPsi.Deg()+360, 360)

	sinL, cosL := math.Sincos(longitude * math.Pi / 180)
	sinB, cosB := math.Sincos(beta.Rad())
	sinE, cosE := math.Sincos((nutation.MeanObliquity(float64(jd)) + dEpsilon).Rad())
	alpha := math.Atan2(sinL*cosE-sinB/cosB*sinE, cosL) * 180 / math.Pi

	return MoonCoordinates{
		Longitude:      longitude,
		Latitude:       beta.Deg(),
		Distance:       distance,
		RightAscension: math.Mod(alpha+360, 360),
		Declination:    math.Asin(sinB*cosE+cosB*sinE*sinL) * 180 / math.Pi,
	}
}

// meanMotionSpeed is the Moon's mean daily motion in degrees.
const meanMotionSpeed = 13.18

func moonPlanetPosition(jd JulianDay) Position {
	m := ApparentMoon(jd)
	return Position{
		Longitude: m.Longitude,
		Latitude:  m.Latitude,
		Distance:  m.Distance / kmPerAU,
		Speed:     meanMotionSpeed,
	}
}

// detailedMoon describes the Moon against the Sun at sunLongitude.
func detailedMoon(jd JulianDay, sunLongitude float64) *LunarPosition {
	m := ApparentMoon(jd)
	t := float64(jd - 2451545.0)
	meanLongitude := math.Mod(218.3164477+13.17639648*t, 360)
	meanAnomaly := math.Mod(134.9633964+13.06499295*t, 360)

	elongation := math.Abs(math.Remainder(m.Longitude-sunLongitude, 360))
	phase := (1 - math.Cos(elongation*math.Pi/180)) / 2

	return &LunarPosition{
		JulianDay:          jd,
		Longitude:          m.Longitude,
		Latitude:           m.Latitude,
		RightAscension:     m.RightAscension,
		Declination:        m.Declination,
		Distance:           m.Distance,
		Phase:              phase,
		PhaseAngle:         elongation,
		Illumination:       phase * 100,
		AngularDiameter:    1873.0 * (6378.14 / m.Distance),
		MeanAnomaly:        meanAnomaly,
		TrueAnomaly:        meanAnomaly + math.Remainder(m.Longitude-meanLongitude, 360),
		ArgumentOfLatitude: math.Mod(m.Longitude-125.0, 360),
		MeanLongitude:      meanLongitude,
		TrueLongitude:      m.Longitude,
	}
}
