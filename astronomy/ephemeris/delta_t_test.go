package ephemeris

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
)

// 2010 and 2025 are the IERS and US Naval Observatory measured values
// (https://maia.usno.navy.mil/ser7/deltat.data), and 2035 is on the line from
// 2025 to 2050. The rest are from Espenak and Meeus, NASA eclipse web site: the
// table on SEhelp/deltat2004.html, and for 1800, 1975 and 2200 the expressions
// on SEhelp/deltatpoly2004.html.
func TestDeltaT(t *testing.T) {
	for _, tt := range []struct {
		year    int
		seconds float64
	}{
		{1800, -18.7}, // long-term parabola
		{1900, -3},
		{1910, 10.4},
		{1930, 24.1},
		{1950, 29},
		{1975, 45.45},
		{2000, 63.8},
		{2010, 66.1},
		{2025, 69.1}, // present, measured
		{2035, 78.7}, // blended
		{2050, 93},
		{2100, 203},
		{2200, 442},
	} {
		jd := TimeToJulianDay(time.Date(tt.year, 1, 1, 0, 0, 0, 0, time.UTC))
		assert.InDelta(t, tt.seconds, DeltaT(jd).Seconds(), 0.5, "%d", tt.year)
		assert.InDelta(t, tt.seconds, float64(TerrestrialTime(jd)-jd)*86400, 0.5, "%d terrestrial time", tt.year)
	}
}
