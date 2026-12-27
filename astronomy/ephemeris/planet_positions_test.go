package ephemeris

import (
	"context"
	"math"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func angleDiff(a, b float64) float64 {
	return math.Abs(math.Mod(a-b+540, 360) - 180)
}

// Reference longitudes from PyEphem (issue #161), tropical, UTC.
func TestPlanetPositionsMatchReference(t *testing.T) {
	rows := []struct {
		when                                             time.Time
		sun, moon, mercury, venus, mars, jupiter, saturn float64
	}{
		{time.Date(2026, 1, 14, 6, 0, 0, 0, time.UTC), 294.07, 243.18, 289.42, 295.88, 292.90, 109.58, 357.07},
		{time.Date(2026, 6, 1, 12, 0, 0, 0, time.UTC), 71.02, 263.41, 90.01, 105.99, 40.13, 114.16, 12.29},
		{time.Date(2026, 12, 26, 20, 0, 0, 0, time.UTC), 275.06, 134.16, 271.68, 228.43, 159.14, 146.71, 8.16},
		{time.Date(2027, 8, 15, 0, 0, 0, 0, time.UTC), 141.98, 296.89, 145.70, 142.80, 198.44, 154.16, 27.86},
		{time.Date(1990, 3, 3, 3, 0, 0, 0, time.UTC), 342.27, 59.63, 329.00, 299.58, 293.70, 90.87, 292.31},
	}

	providers := map[string]EphemerisProvider{"swiss": NewSwissProvider(), "jpl": NewJPLProvider()}
	for name, p := range providers {
		for _, r := range rows {
			pos, err := p.GetPlanetaryPositions(context.Background(), TimeToJulianDay(r.when))
			require.NoError(t, err)
			assert.Empty(t, pos.PlanetAccuracyNote)
			planets := map[string][2]float64{
				"mercury": {pos.Mercury.Longitude, r.mercury}, "venus": {pos.Venus.Longitude, r.venus},
				"mars": {pos.Mars.Longitude, r.mars}, "jupiter": {pos.Jupiter.Longitude, r.jupiter},
				"saturn": {pos.Saturn.Longitude, r.saturn},
			}
			for planet, v := range planets {
				assert.LessOrEqual(t, angleDiff(v[0], v[1]), 0.25, "%s %s %s", name, r.when, planet)
			}
			assert.LessOrEqual(t, angleDiff(pos.Moon.Longitude, r.moon), 0.1, "%s moon %s", name, r.when)
			if name == "swiss" {
				assert.LessOrEqual(t, angleDiff(pos.Sun.Longitude, r.sun), 0.1, "sun %s", r.when)
			}
		}
	}
}

func TestPlanetSpeedNegativeWhenRetrograde(t *testing.T) {
	jd := TimeToJulianDay(time.Date(2026, 12, 26, 20, 0, 0, 0, time.UTC))
	p, err := NewSwissProvider().GetPlanetaryPositions(context.Background(), jd)
	require.NoError(t, err)
	assert.Greater(t, p.Venus.Speed, 0.0)
	assert.Less(t, math.Abs(p.Mars.Latitude), 7.0)

	// Mars is retrograde near opposition (Jan 2025).
	mars, ok := keplerianPlanetPosition(TimeToJulianDay(time.Date(2025, 1, 6, 0, 0, 0, 0, time.UTC)), "mars")
	require.True(t, ok)
	assert.Less(t, mars.Speed, 0.0)
}

func TestPlanetsOutsideRangeCarryNote(t *testing.T) {
	p := NewSwissProvider()
	in, err := p.GetPlanetaryPositions(context.Background(), TimeToJulianDay(time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)))
	require.NoError(t, err)
	assert.Empty(t, in.PlanetAccuracyNote)

	for _, year := range []int{1700, 2100} {
		out, err := p.GetPlanetaryPositions(context.Background(), TimeToJulianDay(time.Date(year, 1, 1, 0, 0, 0, 0, time.UTC)))
		require.NoError(t, err)
		assert.Equal(t, PlanetOutOfRangeNote, out.PlanetAccuracyNote, "year %d", year)
	}
}
