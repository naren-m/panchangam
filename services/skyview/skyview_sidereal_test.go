package skyview

import (
	"context"
	"math"
	"testing"
	"time"

	"github.com/naren-m/panchangam/astronomy"
	"github.com/naren-m/panchangam/astronomy/ephemeris"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func angleDiff(a, b float64) float64 {
	return math.Abs(math.Mod(a-b+540, 360) - 180)
}

// The longitudes come from the reference table in issue #162.
func TestSkyViewSiderealTable(t *testing.T) {
	hyderabad := Observer{Latitude: 17.385, Longitude: 78.4867}
	sanFrancisco := Observer{Latitude: 37.7749, Longitude: -122.4194}
	august := time.Date(2026, 8, 28, 6, 30, 0, 0, time.UTC)
	december := time.Date(2026, 12, 26, 20, 0, 0, 0, time.UTC)

	type want struct {
		longitude  float64
		sign       int
		retrograde bool
	}
	augustSky := map[string]want{
		"sun": {130.76, 5, false}, "moon": {311.84, 11, false}, "mercury": {131.32, 5, false},
		"venus": {175.89, 6, false}, "mars": {76.79, 3, false}, "jupiter": {108.69, 4, false},
		"saturn": {349.66, 12, true}, "rahu": {305.26, 11, true},
	}

	tests := []struct {
		name         string
		observer     Observer
		time         time.Time
		bodies       map[string]want
		sunNakshatra int
		sunPada      int
		lagna        *want // nil means no lagna and a reason
	}{
		{"Hyderabad", hyderabad, august, augustSky, 10, 4, &want{longitude: 214.0, sign: 8}},
		{"San Francisco", sanFrancisco, december, map[string]want{
			"sun": {250.83, 9, false}, "moon": {109.93, 4, false}, "mercury": {247.45, 9, false},
			"venus": {204.20, 7, false}, "mars": {134.91, 5, false}, "jupiter": {122.49, 5, true},
			"saturn": {343.93, 12, false}, "rahu": {298.88, 10, true},
		}, 19, 4, &want{longitude: 340.5, sign: 12}},
		{"polar latitude", Observer{Latitude: 78.22, Longitude: 15.65}, august, augustSky, 10, 4, nil},
		{"southern polar latitude", Observer{Latitude: -70, Longitude: 78.4867}, august, augustSky, 10, 4, nil},
		{"latitude that is not a number", Observer{Latitude: math.NaN()}, august, augustSky, 10, 4, nil},
	}

	service := NewSkyViewService(ephemeris.NewSwissProvider())
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := service.GetSkyView(context.Background(), tt.observer, tt.time)
			require.NoError(t, err)

			points := map[string]SiderealPosition{"rahu": got.Nodes.Rahu.SiderealPosition}
			for _, body := range got.Bodies {
				points[body.ID] = body.SiderealPosition
			}
			for id, w := range tt.bodies {
				p := points[id]
				assert.LessOrEqual(t, angleDiff(p.SiderealLongitude, w.longitude), 0.3,
					"%s longitude %.3f, want %.2f", id, p.SiderealLongitude, w.longitude)
				assert.Equal(t, w.sign, p.Sign, "%s sign", id)
				assert.Equal(t, w.retrograde, p.Retrograde, "%s retrograde", id)
			}
			assert.Equal(t, tt.sunNakshatra, points["sun"].Nakshatra)
			assert.Equal(t, tt.sunPada, points["sun"].Pada)
			assert.Equal(t, "mean", got.Nodes.Method)
			assert.Equal(t, "Lahiri", got.Ayanamsa.Name)
			assert.InDelta(t, 24.23, got.Ayanamsa.Degrees, 0.01)

			if tt.lagna == nil {
				assert.Nil(t, got.Lagna)
				assert.NotEmpty(t, got.LagnaUnavailableReason)
				return
			}
			require.NotNil(t, got.Lagna)
			assert.LessOrEqual(t, angleDiff(got.Lagna.SiderealLongitude, tt.lagna.longitude), 0.5,
				"lagna %.3f, want %.1f", got.Lagna.SiderealLongitude, tt.lagna.longitude)
			assert.Equal(t, tt.lagna.sign, got.Lagna.Sign)
			assert.Empty(t, got.LagnaUnavailableReason)
		})
	}
}

func TestSkyViewAtSeveralMoments(t *testing.T) {
	swiss := ephemeris.NewSwissProvider()
	service := NewSkyViewService(swiss)
	// The day API reads the nakshatra through this calculator.
	dayAPI := astronomy.NewNakshatraCalculator(
		ephemeris.NewManager(swiss, ephemeris.NewJPLProvider(), ephemeris.NewMemoryCache(10, time.Minute)))

	start := time.Date(2026, 1, 3, 5, 45, 0, 0, time.UTC)
	for i := 0; i < 12; i++ {
		moment := start.Add(time.Duration(i) * (30*24*time.Hour + 7*time.Hour))
		got, err := service.GetSkyView(context.Background(), Observer{Latitude: 17.385, Longitude: 78.4867}, moment)
		require.NoError(t, err)

		rahu, ketu := got.Nodes.Rahu, got.Nodes.Ketu

		// Positions are for terrestrial time; the Earth's turning stays on UT.
		ut := ephemeris.TimeToJulianDay(moment)
		tt := ephemeris.TerrestrialTime(ut)
		positions, err := swiss.GetPlanetaryPositions(context.Background(), tt)
		require.NoError(t, err)
		assert.InDelta(t, positions.Sun.Longitude, got.Bodies[0].EclipticCoords.Longitude, 1e-7, "%s", moment)
		assert.InDelta(t, positions.Moon.Longitude, got.Bodies[1].EclipticCoords.Longitude, 1e-7, "%s", moment)
		assert.InDelta(t, positions.Mars.Longitude, got.Bodies[4].EclipticCoords.Longitude, 1e-7, "%s", moment)
		assert.InDelta(t, meanNodeLongitude(float64(tt)), rahu.Longitude, 1e-8, "%s", moment)
		assert.InDelta(t, float64(ut), got.JulianDay, 1e-8, "%s", moment)
		lst := GetLocalSiderealTime(78.4867, moment)
		assert.InDelta(t, lst, got.LocalSiderealTime, 1e-7, "%s", moment)
		for _, body := range got.Bodies {
			want := equatorialToHorizontal(*body.EquatorialCoords, got.Observer, lst)
			assert.InDelta(t, want.Altitude, body.HorizontalCoords.Altitude, 1e-7, "%s %s", moment, body.ID)
			assert.InDelta(t, 0, angleDiff(want.Azimuth, body.HorizontalCoords.Azimuth), 1e-7, "%s %s", moment, body.ID)
		}
		assert.InDelta(t, 0, angleDiff(ketu.Longitude, rahu.Longitude+180), 1e-9, "%s", moment)
		assert.InDelta(t, 0, angleDiff(ketu.SiderealLongitude, rahu.SiderealLongitude+180), 1e-9, "%s", moment)

		nakshatra, err := dayAPI.GetNakshatraForTime(context.Background(), moment)
		require.NoError(t, err)
		require.Equal(t, "moon", got.Bodies[1].ID)
		assert.Equal(t, nakshatra.Number, got.Bodies[1].Nakshatra, "%s", moment)
		assert.Equal(t, nakshatra.Pada, got.Bodies[1].Pada, "%s", moment)
	}
}
