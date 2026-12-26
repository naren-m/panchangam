package suryasiddhanta_test

import (
	"context"
	"math"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/naren-m/panchangam/astronomy"
	"github.com/naren-m/panchangam/astronomy/ephemeris"
	"github.com/naren-m/panchangam/astronomy/suryasiddhanta"
)

func TestAt(t *testing.T) {
	for _, tc := range []struct {
		utc  time.Time
		want suryasiddhanta.Positions
	}{
		{time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC),
			suryasiddhanta.Positions{Sun: 256.037, Moon: 43.622, MeanSun: 256.084, MeanMoon: 43.570}},
		{time.Date(2026, 8, 28, 6, 30, 0, 0, time.UTC),
			suryasiddhanta.Positions{Sun: 130.128, Moon: 311.651, MeanSun: 131.910, MeanMoon: 316.287}},
		{time.Date(2026, 12, 26, 20, 0, 0, 0, time.UTC),
			suryasiddhanta.Positions{Sun: 250.483, Moon: 106.745, MeanSun: 250.737, MeanMoon: 104.861}},
	} {
		t.Run(tc.utc.Format(time.RFC3339), func(t *testing.T) {
			got := suryasiddhanta.At(tc.utc)
			assert.InDelta(t, tc.want.Sun, got.Sun, 0.01, "Sun")
			assert.InDelta(t, tc.want.Moon, got.Moon, 0.01, "Moon")
			assert.InDelta(t, tc.want.MeanSun, got.MeanSun, 0.01, "mean Sun")
			assert.InDelta(t, tc.want.MeanMoon, got.MeanMoon, 0.01, "mean Moon")
		})
	}
}

func TestAverageDifferenceFromModernSky(t *testing.T) {
	provider := ephemeris.NewSwissProvider()
	sum, days := 0.0, 0
	for day := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC); day.Year() < 2028; day = day.AddDate(0, 0, 1) {
		jd := ephemeris.JulianDay(2440587.5 + float64(day.Unix())/86400)
		sky, err := provider.GetPlanetaryPositions(context.Background(), jd)
		require.NoError(t, err)
		book := suryasiddhanta.At(day)
		modern := astronomy.SiderealLongitude(sky.Moon.Longitude, day) - astronomy.SiderealLongitude(sky.Sun.Longitude, day)
		sum += math.Abs(math.Remainder(book.Moon-book.Sun-modern, 360))
		days++
	}
	require.Equal(t, 730, days)
	mean := sum / float64(days)
	t.Logf("mean difference %.3f degrees", mean)
	assert.GreaterOrEqual(t, mean, 0.9)
	assert.LessOrEqual(t, mean, 1.3)
}
