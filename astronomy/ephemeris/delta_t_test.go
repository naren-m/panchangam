package ephemeris

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
)

// The values are from Espenak and Meeus, NASA eclipse web site: the observed and
// predicted table on SEhelp/deltat2004.html, and for 1800, 1975, 2026 and 2200
// the expressions on SEhelp/deltatpoly2004.html.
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
		{2026, 75.1}, // present; measured is about 69
		{2050, 93},
		{2100, 203},
		{2200, 442},
	} {
		jd := TimeToJulianDay(time.Date(tt.year, 1, 1, 0, 0, 0, 0, time.UTC))
		assert.InDelta(t, tt.seconds, DeltaT(jd).Seconds(), 0.5, "%d", tt.year)
		assert.InDelta(t, tt.seconds, float64(TerrestrialTime(jd)-jd)*86400, 0.5, "%d terrestrial time", tt.year)
	}
}
