package ephemeris

import (
	"math"
	"time"
)

// recentDeltaT holds {year, seconds} on 1 January. Up to 2025 these are the
// measured values of the IERS and the US Naval Observatory
// (https://maia.usno.navy.mil/ser7/deltat.data). The 2050 point is not
// measured: it is where Espenak and Meeus's 2050-2150 expression starts.
var recentDeltaT = [...][2]float64{
	{2005, 64.7}, {2010, 66.1}, {2015, 67.6}, {2020, 69.4}, {2025, 69.1},
	{2050, 93},
}

// DeltaT is TT minus UT at a Julian day. From 2005 to 2050 it is a straight line
// between the points of recentDeltaT. Other years use the polynomials of Espenak
// and Meeus, "Polynomial Expressions for Delta T" (NASA eclipse web site,
// https://eclipse.gsfc.nasa.gov/SEhelp/deltatpoly2004.html); before 1900 and
// after 2150 that is their long-term parabola.
func DeltaT(jd JulianDay) time.Duration {
	year := 2000 + (float64(jd)-2451544.5)/365.2425
	century := (year - 1820) / 100
	parabola := -20 + 32*century*century

	// poly evaluates c[0] + c[1]t + c[2]t^2 ... for t years after epoch.
	poly := func(epoch float64, c ...float64) float64 {
		sum := 0.0
		for i := len(c) - 1; i >= 0; i-- {
			sum = sum*(year-epoch) + c[i]
		}
		return sum
	}

	var seconds float64
	switch {
	case year < 1900 || year >= 2150 || math.IsNaN(year):
		seconds = parabola
	case year < 1920:
		seconds = poly(1900, -2.79, 1.494119, -0.0598939, 0.0061966, -0.000197)
	case year < 1941:
		seconds = poly(1920, 21.20, 0.84493, -0.076100, 0.0020936)
	case year < 1961:
		seconds = poly(1950, 29.07, 0.407, -1.0/233, 1.0/2547)
	case year < 1986:
		seconds = poly(1975, 45.45, 1.067, -1.0/260, -1.0/718)
	case year < 2005:
		seconds = poly(2000, 63.86, 0.3345, -0.060374, 0.0017275, 0.000651814, 0.00002373599)
	case year < 2050:
		i := 1
		for i < len(recentDeltaT)-1 && year >= recentDeltaT[i][0] {
			i++
		}
		from, to := recentDeltaT[i-1], recentDeltaT[i]
		seconds = from[1] + (to[1]-from[1])*(year-from[0])/(to[0]-from[0])
	default:
		seconds = parabola - 0.5628*(2150-year)
	}
	return time.Duration(seconds * float64(time.Second))
}

// TerrestrialTime turns a Julian day in UT into one in terrestrial time, which
// is what the ephemeris takes for the Sun, Moon and planets. The Earth's turning
// (sidereal time) stays on UT.
func TerrestrialTime(jd JulianDay) JulianDay {
	return jd + JulianDay(DeltaT(jd).Hours()/24)
}
