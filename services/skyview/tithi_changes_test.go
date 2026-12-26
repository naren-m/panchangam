package skyview

import (
	"context"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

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
