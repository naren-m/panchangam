package astronomy

import (
	"math"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func eclipseTime(t *testing.T, value string) time.Time {
	t.Helper()
	parsed, err := time.Parse("2006-01-02 15:04:05", value)
	require.NoError(t, err)
	return parsed
}

var eclipsesFrom = time.Date(2026, 12, 27, 0, 0, 0, 0, time.UTC)

// The middles and deepest points are astronomy-engine 2.1.19's, from issue #240.
func TestNextEclipses(t *testing.T) {
	tests := []struct {
		body, kind, middle, best string
		deepest                  *GeoPoint
		shortest, longest        time.Duration // from Start to End
	}{
		{EclipseSun, EclipseAnnular, "2027-02-06 15:59:33", "Accra", &GeoPoint{-31.3, -48.5}, 4 * time.Hour, 7 * time.Hour},
		{EclipseSun, EclipseTotal, "2027-08-02 10:06:35", "Luxor", &GeoPoint{25.5, 33.2}, 4 * time.Hour, 7 * time.Hour},
		{EclipseMoon, EclipsePartial, "2028-01-12 04:13:01", "Cayenne", nil, 30 * time.Minute, 90 * time.Minute},
		{EclipseSun, EclipseAnnular, "2028-01-26 15:07:42", "Cayenne", &GeoPoint{3.0, -51.5}, 4 * time.Hour, 7 * time.Hour},
		{EclipseMoon, EclipsePartial, "2028-07-06 18:19:38", "Hyderabad", nil, 2 * time.Hour, 3 * time.Hour},
		{EclipseSun, EclipseTotal, "2028-07-22 02:55:25", "Sydney", &GeoPoint{-15.6, 126.7}, 4 * time.Hour, 7 * time.Hour},
		{EclipseMoon, EclipseTotal, "2028-12-31 16:51:55", "Hyderabad", nil, 200 * time.Minute, 220 * time.Minute},
		{EclipseSun, EclipsePartial, "2029-01-14 17:12:29", "Milpitas", nil, 3 * time.Hour, 6 * time.Hour},
	}

	started := time.Now()
	eclipses := NextEclipses(eclipsesFrom, len(tests))
	best := make([]*EclipseCity, len(eclipses))
	for i, e := range eclipses {
		best[i] = e.BestPlace()
	}
	elapsed := time.Since(started)
	t.Logf("eight eclipses with best places took %s", elapsed)
	// Race and coverage runs, as in CI's test job, are too slow to time.
	if !raceEnabled && testing.CoverMode() == "" {
		assert.Less(t, elapsed, 500*time.Millisecond)
	}

	require.Len(t, eclipses, len(tests))
	for i, tt := range tests {
		t.Run(tt.middle, func(t *testing.T) {
			e := eclipses[i]
			assert.Equal(t, tt.body, e.Body)
			assert.Equal(t, tt.kind, e.Kind)
			assert.WithinDuration(t, eclipseTime(t, tt.middle), e.Middle, 2*time.Minute)
			assert.True(t, e.Start.Before(e.Middle) && e.End.After(e.Middle), "%s %s %s", e.Start, e.Middle, e.End)
			assert.GreaterOrEqual(t, e.End.Sub(e.Start), tt.shortest)
			assert.LessOrEqual(t, e.End.Sub(e.Start), tt.longest)
			require.NotNil(t, best[i])
			assert.Equal(t, tt.best, best[i].Name)
			if tt.deepest == nil {
				assert.Nil(t, e.Deepest)
				return
			}
			require.NotNil(t, e.Deepest)
			assert.InDelta(t, tt.deepest.Latitude, e.Deepest.Latitude, 1)
			east := math.Remainder(e.Deepest.Longitude-tt.deepest.Longitude, 360)
			assert.InDelta(t, 0, east*math.Cos(tt.deepest.Latitude*DegToRad), 1)
		})
	}
}

// The middles are astronomy-engine 2.1.19's: its closest approach, or its rise
// or set where that cuts the eclipse off before or after it.
func TestEclipseLocal(t *testing.T) {
	milpitas, accra := GeoPoint{37.43, -121.9}, GeoPoint{5.6, -0.19}
	london, luxor := GeoPoint{51.51, -0.13}, GeoPoint{25.69, 32.64}
	northPole, southPole := GeoPoint{90, 0}, GeoPoint{-90, 0}
	// index is the eclipse's place in the list from 2026-12-27.
	tests := []struct {
		name     string
		index    int
		place    GeoPoint
		fraction float64 // 0 means not seen
		middle   string
		// The times that must be the place's sunrise, when the Sun comes up or
		// the full Moon goes down part way through.
		startsAtSunrise, endsAtSunrise bool
		// The horizon hides the closest approach.
		setsBeforeClosest, risesAfterClosest bool
	}{
		{name: "Milpitas 2027-02-06", index: 0, place: milpitas},
		{name: "Milpitas 2027-08-02", index: 1, place: milpitas},
		{name: "Milpitas 2028-01-26", index: 3, place: milpitas},
		{name: "Milpitas 2028-07-22", index: 5, place: milpitas},
		{name: "Moon below the horizon throughout", index: 4, place: milpitas},
		{name: "Milpitas Sun rises eclipsed", index: 7, place: milpitas,
			fraction: 0.56, middle: "2029-01-14 16:22:00", startsAtSunrise: true},
		{name: "Milpitas Moon sets eclipsed", index: 6, place: milpitas,
			fraction: 0.196, middle: "2028-12-31 15:24:42", endsAtSunrise: true, setsBeforeClosest: true},
		{name: "ring", index: 0, place: accra, fraction: 0.84, middle: "2027-02-06 17:52:24"},
		{name: "Sun sets during the ring", index: 0, place: GeoPoint{7, 4.5},
			fraction: 0.84, middle: "2027-02-06 17:51:42", setsBeforeClosest: true},
		{name: "total Sun", index: 1, place: luxor, fraction: 1, middle: "2027-08-02 10:05:08"},
		{name: "partial Sun", index: 1, place: london, fraction: 0.418, middle: "2027-08-02 09:00:02"},
		{name: "Sun sets partly covered", index: 3, place: london,
			fraction: 0.53, middle: "2028-01-26 16:38:21", setsBeforeClosest: true},
		{name: "Moon sets during totality", index: 9, place: luxor,
			fraction: 1, middle: "2029-06-26 03:02:51", setsBeforeClosest: true},
		{name: "Moon rises during totality", index: 9, place: milpitas,
			fraction: 1, middle: "2029-06-26 03:28:38", risesAfterClosest: true},
		{name: "north pole total Moon", index: 6, place: northPole, fraction: 1, middle: "2028-12-31 16:51:55"},
		{name: "south pole total Moon", index: 6, place: southPole},
		{name: "south pole partial Moon", index: 4, place: southPole, fraction: 0.327, middle: "2028-07-06 18:19:38"},
		{name: "north pole partial Moon", index: 4, place: northPole},
		{name: "north pole Sun", index: 1, place: northPole},
		{name: "south pole Sun", index: 5, place: southPole},
	}

	eclipses := NextEclipses(eclipsesFrom, 10)
	require.Len(t, eclipses, 10)
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			eclipse := eclipses[tt.index]
			local := eclipse.Local(tt.place)
			if tt.fraction == 0 {
				assert.Equal(t, LocalEclipse{}, local)
				return
			}
			require.True(t, local.Visible)
			assert.InDelta(t, tt.fraction, local.Fraction, 0.02)
			tolerance := 30 * time.Second
			if eclipse.Body == EclipseMoon { // the two ephemerides differ by up to 45 s
				tolerance = time.Minute
			}
			if tt.setsBeforeClosest || tt.risesAfterClosest {
				tolerance = 5 * time.Second // a rise or set, and less than Local's one minute step
			}
			assert.WithinDuration(t, eclipseTime(t, tt.middle), *local.Middle, tolerance)
			assert.False(t, local.Middle.Before(*local.Start))
			assert.False(t, local.End.Before(*local.Middle))
			assert.Equal(t, tt.setsBeforeClosest, local.Middle.Equal(*local.End))
			assert.Equal(t, tt.risesAfterClosest, local.Middle.Equal(*local.Start))
			for at := *local.Start; at.Before(*local.End); at = at.Add(time.Minute) {
				assert.LessOrEqual(t, eclipse.viewFrom(tt.place, utcJulianDay(at)).fraction, local.Fraction+1e-4, "%s", at)
			}
			if !tt.startsAtSunrise && !tt.endsAtSunrise {
				return
			}
			sun, err := CalculateSunTimes(Location{tt.place.Latitude, tt.place.Longitude}, *local.Middle)
			require.NoError(t, err)
			if tt.startsAtSunrise {
				assert.WithinDuration(t, sun.Sunrise, *local.Start, 4*time.Minute)
			}
			if tt.endsAtSunrise {
				assert.WithinDuration(t, sun.Sunrise, *local.End, 4*time.Minute)
				assert.Less(t, local.End.Add(time.Hour), eclipse.End)
			}
		})
	}
}
