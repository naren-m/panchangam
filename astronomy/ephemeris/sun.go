package ephemeris

import (
	"math"

	"github.com/soniakeys/meeus/v3/base"
	"github.com/soniakeys/meeus/v3/solar"
)

// ApparentSun returns the Sun's apparent ecliptic longitude in degrees and its
// distance in AU, seen from the Earth's centre. jd is in terrestrial time.
func ApparentSun(jd JulianDay) (longitude, distanceAU float64) {
	t := base.J2000Century(float64(jd))
	return math.Mod(solar.ApparentLongitude(t).Deg()+360, 360), solar.Radius(t)
}
