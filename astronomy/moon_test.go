package astronomy

import (
	"context"
	"math"
	"testing"
	"time"

	"github.com/naren-m/panchangam/astronomy/ephemeris"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// Meeus, Astronomical Algorithms, example 47.a: 1992 April 12.0 TT, apparent place.
func TestEveryMoonMatchesMeeusExample(t *testing.T) {
	const (
		jde                 = 2448724.5
		longitude, latitude = 133.167265, -3.229126
		distanceKm          = 368409.7
		ra, dec             = 134.688470, 13.768368
		within              = 0.0005 // degrees, under 2"
	)
	ctx := context.Background()

	for name, p := range map[string]ephemeris.EphemerisProvider{"swiss": ephemeris.NewSwissProvider(), "jpl": ephemeris.NewJPLProvider()} {
		all, err := p.GetPlanetaryPositions(ctx, jde)
		require.NoError(t, err)
		assert.InDelta(t, longitude, all.Moon.Longitude, within, "%s planetary longitude", name)
		assert.InDelta(t, latitude, all.Moon.Latitude, within, "%s planetary latitude", name)
		assert.InDelta(t, distanceKm, all.Moon.Distance*149597870.7, 1, "%s planetary distance", name)

		moon, err := p.GetMoonPosition(ctx, jde)
		require.NoError(t, err)
		assert.InDelta(t, longitude, moon.Longitude, within, "%s detailed longitude", name)
		assert.InDelta(t, latitude, moon.Latitude, within, "%s detailed latitude", name)
		assert.InDelta(t, distanceKm, moon.Distance, 1, "%s detailed distance", name)
		assert.InDelta(t, ra, moon.RightAscension, within, "%s right ascension", name)
		assert.InDelta(t, dec, moon.Declination, within, "%s declination", name)
	}

	// Moonrise and moonset take universal time.
	rise := calculateLunarPositionJD(ctx, jde-ephemeris.DeltaT(ephemeris.JulianDay(jde)).Hours()/24)
	assert.InDelta(t, ra, rise.RightAscension, within, "moonrise right ascension")
	assert.InDelta(t, dec, rise.Declination, within, "moonrise declination")
	assert.InDelta(t, distanceKm, rise.Distance, 1, "moonrise distance")
}

// The middle of an eclipse is when the Moon passes closest to the Sun, or to the
// point opposite it. Times are from astronomy-engine 2.1.19 (issue #236).
func TestEclipseMiddles(t *testing.T) {
	ctx := context.Background()
	swiss, jpl := ephemeris.NewSwissProvider(), ephemeris.NewJPLProvider()
	rows := []struct {
		middle string
		lunar  bool
	}{
		{"2027-02-06T15:59:33Z", false},
		{"2027-08-02T10:06:35Z", false},
		{"2028-01-12T04:13:01Z", true},
		{"2028-01-26T15:07:42Z", false},
		{"2028-07-06T18:19:38Z", true},
		{"2028-07-22T02:55:25Z", false},
		{"2028-12-31T16:51:55Z", true},
		{"2029-01-14T17:12:29Z", false},
	}

	for _, r := range rows {
		want, err := time.Parse(time.RFC3339, r.middle)
		require.NoError(t, err)

		for name, p := range map[string]ephemeris.EphemerisProvider{"swiss": swiss, "jpl": jpl} {
			// The Sun is the gateway's in both cases, so only the Moon differs.
			separation := func(at time.Time) float64 {
				jd := ephemeris.TerrestrialTime(ephemeris.TimeToJulianDay(at))
				sun, err := swiss.GetPlanetaryPositions(ctx, jd)
				require.NoError(t, err)
				moon, err := p.GetPlanetaryPositions(ctx, jd)
				require.NoError(t, err)
				target := sun.Sun.Longitude
				if r.lunar {
					target += 180
				}
				return math.Acos(math.Cos(moon.Moon.Latitude*DegToRad) * math.Cos((moon.Moon.Longitude-target)*DegToRad))
			}

			lo, hi := want.Add(-3*time.Hour), want.Add(3*time.Hour)
			for hi.Sub(lo) > time.Second {
				third := hi.Sub(lo) / 3
				if separation(lo.Add(third)) < separation(hi.Add(-third)) {
					hi = hi.Add(-third)
				} else {
					lo = lo.Add(third)
				}
			}
			assert.WithinDuration(t, want, lo, 2*time.Minute, "%s Moon, eclipse of %s", name, r.middle)
		}
	}
}
