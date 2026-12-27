package skyview

import (
	"context"
	"encoding/json"
	"math"
	"testing"
	"time"

	"github.com/naren-m/panchangam/astronomy"
	"github.com/naren-m/panchangam/astronomy/ephemeris"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// discCovered is the part of a disc of radius a that a disc of radius b hides
// when their centres are s apart, for discs that overlap only in part.
func discCovered(s, a, b float64) float64 {
	if s >= a+b {
		return 0
	}
	p := math.Acos((s*s + a*a - b*b) / (2 * s * a))
	q := math.Acos((s*s + b*b - a*a) / (2 * s * b))
	return (a*a*(p-math.Sin(2*p)/2) + b*b*(q-math.Sin(2*q)/2)) / (math.Pi * a * a)
}

// The Sun and Moon as seen from the place, issue #261.
func TestSkyViewTopocentric(t *testing.T) {
	eclipse := astronomy.NextEclipses(time.Date(2029, 1, 1, 0, 0, 0, 0, time.UTC), 1)[0]
	local := eclipse.Local(astronomy.GeoPoint{Latitude: 37.43, Longitude: -121.91})
	require.True(t, local.Visible)

	// At this moment the Moon is near perigee, so its shift is near the largest.
	perigee := time.Date(2026, 12, 24, 12, 0, 0, 0, time.UTC)

	tests := []struct {
		name     string
		observer Observer
		time     time.Time
		check    func(t *testing.T, sun, moon CelestialBody)
	}{
		{"Moon on the horizon", Observer{Longitude: -83.0252}, perigee,
			func(t *testing.T, _, moon CelestialBody) {
				assert.InDelta(t, 0, moon.HorizontalCoords.Altitude, 0.01)
				assert.InDelta(t, 1.02, moon.HorizontalCoords.Altitude-moon.Topocentric.Altitude, 0.01)
			}},
		{"Moon overhead of a high place", Observer{Latitude: 26.6037, Longitude: -173.0252, Altitude: 4000}, perigee,
			func(t *testing.T, _, moon CelestialBody) {
				assert.InDelta(t, 90, moon.HorizontalCoords.Altitude, 0.01)
				assert.InDelta(t, moon.HorizontalCoords.Altitude, moon.Topocentric.Altitude, 0.01)
				// Nearer than from the centre by the Earth's radius there and the height.
				nearer := (moon.HorizontalCoords.Distance - moon.Topocentric.Distance) * kmPerAU
				assert.InDelta(t, 6373.9+4, nearer, 1)
			}},
		{"Milpitas at the middle of the eclipse", Observer{Latitude: 37.43, Longitude: -121.91}, *local.Middle,
			func(t *testing.T, sun, moon CelestialBody) {
				s, m := sun.Topocentric, moon.Topocentric
				got := discCovered(angularSeparation(s.Altitude, s.Azimuth, m.Altitude, m.Azimuth)*degToRad,
					math.Asin(696000/(s.Distance*kmPerAU)),
					math.Asin(0.2725076*6378.137/(m.Distance*kmPerAU)))
				assert.InDelta(t, local.Fraction, got, 0.005)
			}},
	}

	service := NewSkyViewService(ephemeris.NewSwissProvider())
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := service.GetSkyView(context.Background(), tt.observer, tt.time)
			require.NoError(t, err)
			require.NotNil(t, got.Bodies[0].Topocentric)
			require.NotNil(t, got.Bodies[1].Topocentric)
			tt.check(t, got.Bodies[0], got.Bodies[1])

			for i, body := range got.Bodies {
				encoded, err := json.Marshal(body)
				require.NoError(t, err)
				if i < 2 {
					assert.Contains(t, string(encoded), `"topocentric":{"azimuth":`, body.ID)
				} else {
					assert.NotContains(t, string(encoded), "topocentric", body.ID)
				}
			}
		})
	}
}
