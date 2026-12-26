package ephemeris

import "math"

// Planet positions for Mercury to Saturn, shared by SwissProvider and JPLProvider.
//
// Method: the JPL "Keplerian elements for approximate positions of the major
// planets", table 1 (valid 1800 AD to 2050 AD). Kepler's equation gives the
// heliocentric ecliptic position of the planet and of the Earth-Moon
// barycentre; subtracting the two gives the view from Earth, corrected for
// light time, and a general precession term moves longitude from the J2000
// ecliptic to the ecliptic of date. Aberration and nutation are not applied
// (about 20 arc seconds), which is far inside the 0.25 degree accuracy goal.
//
// Dates outside 1800-2050: the elements are still extrapolated, but the error
// grows with distance from the range. PlanetsInAccurateRange reports whether a
// date is inside it, and the providers put a note in
// PlanetaryPositions.PlanetAccuracyNote when it is not, which the sky-view API
// passes on. Positions are never silently presented as accurate.

const (
	// Julian days of 1800-01-01 00:00 and 2051-01-01 00:00 UT, the span of JPL table 1.
	planetRangeStartJD = 2378496.5
	planetRangeEndJD   = 2470172.5

	lightTimeDaysPerAU = 0.0057755183 // days for light to travel 1 AU

	// PlanetOutOfRangeNote is shown when planets are computed outside 1800-2050.
	PlanetOutOfRangeNote = "Mercury to Saturn are outside 1800-2050, the span of the approximate Keplerian elements; positions are extrapolated and less accurate"
)

// keplerElements holds a, e, I, L, long.peri, long.node at J2000 and their rates per Julian century.
type keplerElements struct {
	a, aDot, e, eDot, i, iDot, l, lDot, peri, periDot, node, nodeDot float64
}

var keplerTable = map[string]keplerElements{
	"mercury": {0.38709927, 0.00000037, 0.20563593, 0.00001906, 7.00497902, -0.00594749, 252.25032350, 149472.67411175, 77.45779628, 0.16047689, 48.33076593, -0.12534081},
	"venus":   {0.72333566, 0.00000390, 0.00677672, -0.00004107, 3.39467605, -0.00078890, 181.97909950, 58517.81538729, 131.60246718, 0.00268329, 76.67984255, -0.27769418},
	"earth":   {1.00000261, 0.00000562, 0.01671123, -0.00004392, -0.00001531, -0.01294668, 100.46457166, 35999.37244981, 102.93768193, 0.32327364, 0.0, 0.0},
	"mars":    {1.52371034, 0.00001847, 0.09339410, 0.00007882, 1.84969142, -0.00813131, -4.55343205, 19140.30268499, -23.94362959, 0.44441088, 49.55953891, -0.29257343},
	"jupiter": {5.20288700, -0.00011607, 0.04838624, -0.00013253, 1.30439695, -0.00183714, 34.39644051, 3034.74612775, 14.72847983, 0.21252668, 100.47390909, 0.20469106},
	"saturn":  {9.53667594, -0.00125060, 0.05386179, -0.00050991, 2.48599187, 0.00193609, 49.95424423, 1222.49362201, 92.59887831, -0.41897216, 113.66242448, -0.28867794},
}

// PlanetsInAccurateRange reports whether jd is inside 1800-2050.
func PlanetsInAccurateRange(jd JulianDay) bool {
	return float64(jd) >= planetRangeStartJD && float64(jd) <= planetRangeEndJD
}

// planetNote returns the accuracy note for jd, or "" when it is inside the valid range.
func planetNote(jd JulianDay) string {
	if PlanetsInAccurateRange(jd) {
		return ""
	}
	return PlanetOutOfRangeNote
}

// heliocentricJ2000 returns the heliocentric ecliptic (J2000) rectangular position in AU.
func heliocentricJ2000(el keplerElements, jd float64) (x, y, z float64) {
	t := (jd - 2451545.0) / 36525.0
	rad := math.Pi / 180.0
	a := el.a + el.aDot*t
	e := el.e + el.eDot*t
	inc := (el.i + el.iDot*t) * rad
	peri := el.peri + el.periDot*t
	node := (el.node + el.nodeDot*t) * rad
	omega := peri*rad - node
	m := math.Mod(el.l+el.lDot*t-peri, 360.0) * rad

	// Solve Kepler's equation E - e sin E = M by Newton iteration.
	ecc := m + e*math.Sin(m)
	for n := 0; n < 20; n++ {
		d := (ecc - e*math.Sin(ecc) - m) / (1 - e*math.Cos(ecc))
		ecc -= d
		if math.Abs(d) < 1e-12 {
			break
		}
	}

	xp := a * (math.Cos(ecc) - e)
	yp := a * math.Sqrt(1-e*e) * math.Sin(ecc)

	cw, sw := math.Cos(omega), math.Sin(omega)
	cn, sn := math.Cos(node), math.Sin(node)
	ci, si := math.Cos(inc), math.Sin(inc)
	x = (cw*cn-sw*sn*ci)*xp + (-sw*cn-cw*sn*ci)*yp
	y = (cw*sn+sw*cn*ci)*xp + (-sw*sn+cw*cn*ci)*yp
	z = (sw*si)*xp + (cw*si)*yp
	return
}

// geocentricLongitude returns longitude (degrees, unwrapped to 0-360), latitude (degrees)
// and distance (AU) of the planet from Earth at jd, in the ecliptic of date, with light time.
func geocentricLongitude(planet keplerElements, jd float64) (lon, lat, dist float64) {
	ex, ey, ez := heliocentricJ2000(keplerTable["earth"], jd)
	var dx, dy, dz float64
	tau := 0.0
	for n := 0; n < 4; n++ {
		px, py, pz := heliocentricJ2000(planet, jd-tau)
		dx, dy, dz = px-ex, py-ey, pz-ez
		dist = math.Sqrt(dx*dx + dy*dy + dz*dz)
		tau = dist * lightTimeDaysPerAU
	}
	t := (jd - 2451545.0) / 36525.0
	precession := 1.396971*t + 0.0003086*t*t // general precession in longitude, degrees
	lon = math.Mod(math.Atan2(dy, dx)*180/math.Pi+precession+720, 360)
	lat = math.Asin(dz/dist) * 180 / math.Pi
	return
}

// keplerianPlanetPosition returns the geocentric position of Mercury, Venus, Mars,
// Jupiter or Saturn. ok is false for any other name. Speed is in degrees per day
// from a one-day central difference, and is negative when the planet is retrograde.
func keplerianPlanetPosition(jd JulianDay, planet string) (Position, bool) {
	el, found := keplerTable[planet]
	if !found || planet == "earth" {
		return Position{}, false
	}
	j := float64(jd)
	lon, lat, dist := geocentricLongitude(el, j)
	lonBefore, _, _ := geocentricLongitude(el, j-0.5)
	lonAfter, _, _ := geocentricLongitude(el, j+0.5)
	delta := math.Mod(lonAfter-lonBefore+540, 360) - 180
	return Position{Longitude: lon, Latitude: lat, Distance: dist, Speed: delta}, true
}
