package skyview

import (
	"context"
	"math"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/naren-m/panchangam/astronomy"
	"github.com/naren-m/panchangam/astronomy/ephemeris"
)

// The rows are the table in issue #205, in local time.
func TestTithiChangesSkyAndBookTimes(t *testing.T) {
	milpitas := Observer{Latitude: 37.4323, Longitude: -121.8996, Timezone: "America/Los_Angeles"}
	hyderabad := Observer{Latitude: 17.385, Longitude: 78.4867, Timezone: "Asia/Kolkata"}
	service := NewSkyViewService(ephemeris.NewSwissProvider())

	for _, tc := range []struct {
		name            string
		observer        Observer
		day, sky, book  string
		bookAfterSkyMin int
	}{
		{"Milpitas", milpitas, "2026-12-26", "2026-12-27 03:44", "2026-12-27 09:23", 339},
		{"Hyderabad", hyderabad, "2026-12-26", "2026-12-26 20:06", "2026-12-27 01:01", 296},
		{"Hyderabad", hyderabad, "2026-08-28", "2026-08-28 09:49", "2026-08-28 08:53", -56},
		{"Milpitas", milpitas, "2027-03-08", "2027-03-09 02:11", "2027-03-09 01:29", -42},
		{"Hyderabad", hyderabad, "2027-01-15", "2027-01-15 14:14", "2027-01-15 08:54", -320},
		{"Milpitas", milpitas, "2026-05-27", "2026-05-27 19:28", "2026-05-27 19:59", 32},
	} {
		t.Run(tc.name+" "+tc.day, func(t *testing.T) {
			zone, err := time.LoadLocation(tc.observer.Timezone)
			require.NoError(t, err)
			local := func(layout, value string) time.Time {
				parsed, err := time.ParseInLocation(layout, value, zone)
				require.NoError(t, err)
				return parsed
			}

			response, err := service.GetSkyView(context.Background(), tc.observer, local("2006-01-02 15:04", tc.day+" 12:00"))
			require.NoError(t, err)
			require.Len(t, response.TithiChanges, 1)
			change := response.TithiChanges[0]
			t.Logf("sky %s, book %s", change.SkyTime.In(zone), change.BookTime.In(zone))

			assert.WithinDuration(t, local("2006-01-02 15:04", tc.sky), change.SkyTime, 2*time.Minute, "sky")
			assert.WithinDuration(t, local("2006-01-02 15:04", tc.book), change.BookTime, 2*time.Minute, "book")
			assert.InDelta(t, tc.bookAfterSkyMin, change.BookTime.Sub(change.SkyTime).Minutes(), 3, "difference")
		})
	}
}

// Sky view and the day view's limb_intervals must change tithi and nakshatra
// together (issue #260).
func TestSkyViewAgreesWithLimbIntervalsForAMonth(t *testing.T) {
	const within = 4 * time.Second
	ctx := context.Background()
	observer := Observer{Latitude: 17.385, Longitude: 78.4867, Timezone: "Asia/Kolkata"}
	swiss := ephemeris.NewSwissProvider()
	service := NewSkyViewService(swiss)
	cache := ephemeris.NewMemoryCache(1000, time.Hour)
	defer func() { _ = cache.Close() }()
	manager := ephemeris.NewManager(swiss, nil, cache)

	counts := map[astronomy.LimbKind]int{astronomy.LimbTithi: 30, astronomy.LimbNakshatra: 27}
	edges := 0
	// One day at a time, as the day view asks for them.
	month := time.Date(2027, 1, 1, 0, 0, 0, 0, time.UTC)
	for day := month; day.Before(month.AddDate(0, 1, 0)); day = day.AddDate(0, 0, 1) {
		intervals, err := astronomy.CalculateLimbIntervals(ctx, manager, day, day.AddDate(0, 0, 1))
		require.NoError(t, err)
		for _, interval := range intervals {
			count := counts[interval.Kind]
			// An interval that began before this day was checked on its own day.
			if count == 0 || interval.Start.Before(day) || !interval.Start.Before(day.AddDate(0, 0, 1)) {
				continue
			}
			edges++
			previous := (interval.Number+count-2)%count + 1
			for offset, want := range map[time.Duration]int{-within: previous, within: interval.Number} {
				got, err := service.GetSkyView(ctx, observer, interval.Start.Add(offset))
				require.NoError(t, err)
				value := got.Bodies[1].Nakshatra
				if interval.Kind == astronomy.LimbTithi {
					apart := got.Bodies[1].EclipticCoords.Longitude - got.Bodies[0].EclipticCoords.Longitude
					value = int(math.Mod(apart+360, 360)/12) + 1
				}
				assert.Equal(t, want, value, "%s %s %+v", interval.Kind, interval.Start, offset)
			}
		}
	}
	assert.Greater(t, edges, 55)
}
