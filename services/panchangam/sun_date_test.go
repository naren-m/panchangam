package panchangam

import (
	"context"
	"fmt"
	"regexp"
	"strconv"
	"testing"
	"time"

	"github.com/naren-m/panchangam/astronomy"
	ppb "github.com/naren-m/panchangam/proto"
	"github.com/stretchr/testify/require"
)

var tithiPakshaDay = regexp.MustCompile(`(Shukla|Krishna) Paksha Day (\d+)`)

// TestSunriseSunsetOnRequestedLocalDate checks that sunrise falls on the requested local
// calendar date, that sunset is the next one after it, and that the muhurtas and tithi built from them agree.
// Reference times are PyEphem (Reykjavik: Meeus, Astronomical Algorithms, chapter 25), local, rounded to the minute, so the tolerance is 3 minutes plus 30 seconds; an empty sunrise means no reference value.
func TestSunriseSunsetOnRequestedLocalDate(t *testing.T) {
	tests := []struct {
		name         string
		lat, lng     float64
		zone, date   string
		sunrise, set string // a set before the sunrise is on the next date
		tithiAtRise  int
	}{
		{"Hyderabad", 17.385, 78.4867, "Asia/Kolkata", "2026-06-21", "05:41", "18:54", 7},
		{"SF June", 37.7749, -122.4194, "America/Los_Angeles", "2026-06-21", "05:46", "20:36", 8},
		{"SF Dec", 37.7749, -122.4194, "America/Los_Angeles", "2026-12-25", "07:21", "16:58", 17},
		{"Honolulu", 21.31, -157.86, "Pacific/Honolulu", "2026-06-21", "05:49", "19:17", 8},
		{"Sydney June", -33.87, 151.21, "Australia/Sydney", "2026-06-21", "06:58", "16:55", 7},
		{"Sydney Dec", -33.87, 151.21, "Australia/Sydney", "2026-12-25", "05:41", "20:08", 16},
		{"Tokyo", 35.68, 139.69, "Asia/Tokyo", "2026-06-21", "04:24", "19:01", 7},
		{"London", 51.5, -0.12, "Europe/London", "2026-06-21", "04:40", "21:23", 7},
		{"Kiritimati", 1.87, -157.4, "Pacific/Kiritimati", "2026-06-21", "", "", 0},
		{"Reykjavik", 64.1466, -21.9426, "Atlantic/Reykjavik", "2027-06-25", "02:57", "00:03", 0},
	}
	server := NewPanchangamServer()
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			zone, err := time.LoadLocation(tc.zone)
			require.NoError(t, err)
			day, err := time.ParseInLocation("2006-01-02", tc.date, zone)
			require.NoError(t, err)

			sun, err := astronomy.CalculateSunTimes(astronomy.Location{Latitude: tc.lat, Longitude: tc.lng}, day)
			require.NoError(t, err)
			rise, set := sun.Sunrise.In(zone), sun.Sunset.In(zone)
			require.Equal(t, tc.date, rise.Format("2006-01-02"), "sunrise date")
			setDate := tc.date
			if tc.set < tc.sunrise {
				setDate = day.AddDate(0, 0, 1).Format("2006-01-02")
			}
			require.Equal(t, setDate, set.Format("2006-01-02"), "sunset date")
			require.True(t, set.After(rise), "sunset after sunrise")
			if tc.sunrise != "" {
				for _, c := range []struct {
					got        time.Time
					date, want string
				}{{rise, tc.date, tc.sunrise}, {set, setDate, tc.set}} {
					want, err := time.ParseInLocation("2006-01-02 15:04", c.date+" "+c.want, zone)
					require.NoError(t, err)
					require.InDelta(t, 0, c.got.Sub(want).Minutes(), 3.5, "got %s want %s", c.got, want)
				}
			}

			resp, err := server.Get(context.Background(), &ppb.GetPanchangamRequest{
				Date: tc.date, Latitude: tc.lat, Longitude: tc.lng, Timezone: tc.zone,
				Region: "Test", CalculationMethod: "Drik", Locale: "en",
			})
			require.NoError(t, err)
			data := resp.PanchangamData

			ms := data.Muhurtas
			require.Len(t, ms, 30)
			var prevEnd time.Time
			for i, m := range ms {
				start, err := time.Parse(time.RFC3339, m.Start)
				require.NoError(t, err)
				end, err := time.Parse(time.RFC3339, m.End)
				require.NoError(t, err)
				require.True(t, end.After(start), "muhurta %d ends after it starts", m.Number)
				if i > 0 {
					require.True(t, start.Equal(prevEnd), "muhurta %d starts where %d ends", m.Number, m.Number-1)
				}
				prevEnd = end
			}
			first, _ := time.Parse(time.RFC3339, ms[0].Start)
			require.True(t, first.Equal(rise), "first muhurta starts at sunrise")
			eighth, _ := time.Parse(time.RFC3339, ms[7].Start)
			abhijit := panchangamEventTime(t, data.Events, "ABHIJIT_MUHURTA")
			require.Equal(t, eighth.In(zone).Format("15:04:05"), abhijit.Format("15:04:05"), "8th muhurta starts at Abhijit")

			if tc.tithiAtRise != 0 {
				m := tithiPakshaDay.FindStringSubmatch(data.Tithi)
				require.NotNil(t, m, data.Tithi)
				n, _ := strconv.Atoi(m[2])
				if m[1] == "Krishna" {
					n += 15
				}
				require.Equal(t, tc.tithiAtRise, n, fmt.Sprintf("tithi at sunrise: %s", data.Tithi))
			}
		})
	}
}
