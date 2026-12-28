package astronomy

import (
	"context"
	"testing"
	"time"

	"github.com/naren-m/panchangam/observability"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestCalculateSunTimes(t *testing.T) {
	// Initialize observability for testing
	observability.NewLocalObserver()

	tests := []struct {
		name     string
		location Location
		date     time.Time
		desc     string
		// Optional local "15:04:05" times, compared within tolerance, and tithi at sunrise.
		// A wantSet before wantRise is on the next date.
		// Unless desc names a reference, the times are what our formula gives. "First" and "last" are its days
		// too: the real sky can differ by a minute or two, which moves them by one date.
		wantRise, wantSet string
		tolerance         time.Duration
		wantTithi         int
		wantErr           string
	}{
		{
			name: "Equator Equinox",
			location: Location{
				Latitude:  0.0,
				Longitude: 0.0,
			},
			date: time.Date(2024, 3, 20, 0, 0, 0, 0, time.UTC),
			desc: "Should have approximately 12-hour day",
		},
		{
			name: "New York Summer Solstice",
			location: Location{
				Latitude:  40.7128,
				Longitude: -74.0060,
			},
			date: time.Date(2024, 6, 21, 0, 0, 0, 0, time.FixedZone("EDT", -4*3600)),
			desc: "Should have long day (>12 hours)",
		},
		{
			name: "London Winter Solstice",
			location: Location{
				Latitude:  51.5074,
				Longitude: -0.1278,
			},
			date: time.Date(2024, 12, 21, 0, 0, 0, 0, time.UTC),
			desc: "Should have short day (<12 hours)",
		},
		{
			name: "Chennai India",
			location: Location{
				Latitude:  13.0827,
				Longitude: 80.2707,
			},
			date: time.Date(2024, 3, 15, 0, 0, 0, 0, time.UTC),
			desc: "Tropical location",
		},
		{
			name: "Sydney Australia",
			location: Location{
				Latitude:  -33.8688,
				Longitude: 151.2093,
			},
			date: time.Date(2024, 1, 15, 0, 0, 0, 0, time.FixedZone("AEDT", 11*3600)),
			desc: "Southern hemisphere summer",
		},
		{
			name:     "Hyderabad 2027-03-22",
			location: Location{Latitude: 17.385, Longitude: 78.4867},
			date:     time.Date(2027, 3, 22, 0, 0, 0, 0, loadZone(t, "Asia/Kolkata")),
			desc:     "PyEphem reference, 22 March (issue #197)",
			wantRise: "06:19:00", wantSet: "18:27:00", tolerance: 2 * time.Minute, wantTithi: 15,
		},
		{
			name:     "Milpitas 2027-03-22",
			location: Location{Latitude: 37.4323, Longitude: -121.9066},
			date:     time.Date(2027, 3, 22, 0, 0, 0, 0, loadZone(t, "America/Los_Angeles")),
			desc:     "PyEphem reference, 22 March (issue #197)",
			wantRise: "07:08:00", wantSet: "19:21:00", tolerance: 2 * time.Minute, wantTithi: 16,
		},
		{
			name:     "Sydney 2027-03-22",
			location: Location{Latitude: -33.87, Longitude: 151.21},
			date:     time.Date(2027, 3, 22, 0, 0, 0, 0, loadZone(t, "Australia/Sydney")),
			desc:     "PyEphem reference, 22 March (issue #197)",
			wantRise: "06:59:00", wantSet: "19:04:00", tolerance: 2 * time.Minute, wantTithi: 15,
		},
		{
			name:     "Hyderabad 2027-03-23",
			location: Location{Latitude: 17.385, Longitude: 78.4867},
			date:     time.Date(2027, 3, 23, 0, 0, 0, 0, loadZone(t, "Asia/Kolkata")),
			desc:     "Unchanged from before the 22 March fix",
			wantRise: "06:18:17", wantSet: "18:27:23", tolerance: time.Second,
		},
		{
			name:     "Hyderabad 2027-06-21",
			location: Location{Latitude: 17.385, Longitude: 78.4867},
			date:     time.Date(2027, 6, 21, 0, 0, 0, 0, loadZone(t, "Asia/Kolkata")),
			desc:     "Unchanged from before the 22 March fix",
			wantRise: "05:42:40", wantSet: "18:52:45", tolerance: time.Second,
		},
		{
			name:     "Milpitas 2027-03-23",
			location: Location{Latitude: 37.4323, Longitude: -121.9066},
			date:     time.Date(2027, 3, 23, 0, 0, 0, 0, loadZone(t, "America/Los_Angeles")),
			desc:     "Unchanged from before the 22 March fix",
			wantRise: "07:07:37", wantSet: "19:21:12", tolerance: time.Second,
		},
		{
			name:     "Milpitas 2027-06-21",
			location: Location{Latitude: 37.4323, Longitude: -121.9066},
			date:     time.Date(2027, 6, 21, 0, 0, 0, 0, loadZone(t, "America/Los_Angeles")),
			desc:     "Unchanged from before the 22 March fix",
			wantRise: "05:46:55", wantSet: "20:31:40", tolerance: time.Second,
		},
		{
			name:     "Sydney 2027-03-23",
			location: Location{Latitude: -33.87, Longitude: 151.21},
			date:     time.Date(2027, 3, 23, 0, 0, 0, 0, loadZone(t, "Australia/Sydney")),
			desc:     "Unchanged from before the 22 March fix",
			wantRise: "07:00:12", wantSet: "19:03:41", tolerance: time.Second,
		},
		{
			name:     "Sydney 2027-06-21",
			location: Location{Latitude: -33.87, Longitude: 151.21},
			date:     time.Date(2027, 6, 21, 0, 0, 0, 0, loadZone(t, "Australia/Sydney")),
			desc:     "Unchanged from before the 22 March fix",
			wantRise: "06:59:55", wantSet: "16:53:43", tolerance: time.Second,
		},
		{
			name:     "Reykjavik 2027-06-16",
			location: Location{Latitude: 64.1466, Longitude: -21.9426},
			date:     time.Date(2027, 6, 16, 0, 0, 0, 0, loadZone(t, "Atlantic/Reykjavik")),
			desc:     "Last day with sunset before midnight",
			wantRise: "02:56:55", wantSet: "23:59:46", tolerance: time.Second,
		},
		{
			name:     "Reykjavik 2027-06-17",
			location: Location{Latitude: 64.1466, Longitude: -21.9426},
			date:     time.Date(2027, 6, 17, 0, 0, 0, 0, loadZone(t, "Atlantic/Reykjavik")),
			desc:     "First day with sunset after midnight (issue #288)",
			wantRise: "02:56:13", wantSet: "00:00:54", tolerance: time.Second,
		},
		{
			name:     "Reykjavik 2027-06-25",
			location: Location{Latitude: 64.1466, Longitude: -21.9426},
			date:     time.Date(2027, 6, 25, 0, 0, 0, 0, loadZone(t, "Atlantic/Reykjavik")),
			desc:     "Reference from Meeus, Astronomical Algorithms, chapter 25",
			wantRise: "02:57:09", wantSet: "00:03:05", tolerance: 2 * time.Minute,
		},
		{
			name:     "Reykjavik 2027-06-29",
			location: Location{Latitude: 64.1466, Longitude: -21.9426},
			date:     time.Date(2027, 6, 29, 0, 0, 0, 0, loadZone(t, "Atlantic/Reykjavik")),
			desc:     "Last day with sunset after midnight",
			wantRise: "03:01:48", wantSet: "00:00:28", tolerance: time.Second,
		},
		{
			name:     "Reykjavik 2027-06-30",
			location: Location{Latitude: 64.1466, Longitude: -21.9426},
			date:     time.Date(2027, 6, 30, 0, 0, 0, 0, loadZone(t, "Atlantic/Reykjavik")),
			desc:     "Sunset is before midnight again",
			wantRise: "03:03:22", wantSet: "23:59:18", tolerance: time.Second,
		},
		{
			name:     "Oulu 2027-06-10",
			location: Location{Latitude: 65.0121, Longitude: 25.4651},
			date:     time.Date(2027, 6, 10, 0, 0, 0, 0, loadZone(t, "Europe/Helsinki")),
			desc:     "First day with sunset after midnight, east",
			wantRise: "02:32:25", wantSet: "00:02:31", tolerance: time.Second,
		},
		{
			name:     "Oulu 2027-07-06",
			location: Location{Latitude: 65.0121, Longitude: 25.4651},
			date:     time.Date(2027, 7, 6, 0, 0, 0, 0, loadZone(t, "Europe/Helsinki")),
			desc:     "Last day with sunset after midnight, east",
			wantRise: "02:45:14", wantSet: "00:00:23", tolerance: time.Second,
		},
		{
			name:     "Rovaniemi 2027-06-06",
			location: Location{Latitude: 66.5039, Longitude: 25.7294},
			date:     time.Date(2027, 6, 6, 0, 0, 0, 0, loadZone(t, "Europe/Helsinki")),
			desc:     "The next day is polar day",
			wantRise: "01:33:01", wantSet: "00:58:17", tolerance: time.Second,
		},
		{
			name:     "Rovaniemi 2027-07-07",
			location: Location{Latitude: 66.5039, Longitude: 25.7294},
			date:     time.Date(2027, 7, 7, 0, 0, 0, 0, loadZone(t, "Europe/Helsinki")),
			desc:     "The day before is polar day",
			wantRise: "01:35:41", wantSet: "01:08:10", tolerance: time.Second,
		},
		{
			name:     "Uelen 2027-06-07",
			location: Location{Latitude: 66.1594, Longitude: -169.8086},
			date:     time.Date(2027, 6, 7, 0, 0, 0, 0, loadZone(t, "Asia/Anadyr")),
			desc:     "Two sunrises on one date, the first one counts",
			wantRise: "00:02:30", wantSet: "22:33:08", tolerance: 5 * time.Second,
		},
		{
			name:     "Uelen 2027-07-06",
			location: Location{Latitude: 66.1594, Longitude: -169.8086},
			date:     time.Date(2027, 7, 6, 0, 0, 0, 0, loadZone(t, "Asia/Anadyr")),
			desc:     "Sunrise drifts across midnight and skips this date",
			wantErr:  "no sunrise on this date at this place",
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			sunTimes, err := CalculateSunTimes(tt.location, tt.date)
			if tt.wantErr != "" {
				require.ErrorContains(t, err, tt.wantErr)
				require.Nil(t, sunTimes)
				return
			}
			require.NoError(t, err)
			require.NotNil(t, sunTimes)

			if tt.wantRise != "" {
				setDate := tt.date
				if tt.wantSet < tt.wantRise {
					setDate = setDate.AddDate(0, 0, 1)
				}
				for _, c := range []struct {
					got, date time.Time
					want      string
				}{{sunTimes.Sunrise, tt.date, tt.wantRise}, {sunTimes.Sunset, setDate, tt.wantSet}} {
					want, err := time.ParseInLocation("2006-01-02 15:04:05",
						c.date.Format("2006-01-02")+" "+c.want, tt.date.Location())
					require.NoError(t, err)
					assert.WithinDuration(t, want, c.got, tt.tolerance)
				}
			}
			if tt.wantTithi != 0 {
				tithi, err := NewTithiCalculator(newTestEphemerisManager()).GetTithiForTimeWithCalendarSystem(
					context.Background(), sunTimes.Sunrise, "Purnimanta")
				require.NoError(t, err)
				assert.Equal(t, tt.wantTithi, tithi.Number, "tithi at sunrise")
			}

			// Basic validation - times should be valid
			assert.NotZero(t, sunTimes.Sunrise)
			assert.NotZero(t, sunTimes.Sunset)

			// Sunrise and sunset should be on the same day (allowing for timezone differences)
			// For locations crossing UTC boundaries, day may differ by 1
			sunriseDay := sunTimes.Sunrise.In(tt.date.Location()).Day()
			sunsetDay := sunTimes.Sunset.In(tt.date.Location()).Day()
			targetDay := tt.date.Day()

			assert.True(t, sunriseDay == targetDay || sunriseDay == targetDay-1 || sunriseDay == targetDay+1,
				"Sunrise day %d should be within 1 day of target day %d", sunriseDay, targetDay)
			assert.True(t, sunsetDay == targetDay || sunsetDay == targetDay-1 || sunsetDay == targetDay+1,
				"Sunset day %d should be within 1 day of target day %d", sunsetDay, targetDay)

			// For most locations, sunset should be after sunrise
			if tt.location.Latitude < 70 && tt.location.Latitude > -70 {
				// Skip polar regions
				dayLength := sunTimes.Sunset.Sub(sunTimes.Sunrise)
				assert.Positive(t, dayLength.Minutes())
				t.Logf("Location: %s, Sunrise: %s, Sunset: %s, Day length: %v",
					tt.name, sunTimes.Sunrise.Format("15:04:05"), sunTimes.Sunset.Format("15:04:05"), dayLength)
			}
		})
	}
}

func loadZone(t *testing.T, name string) *time.Location {
	t.Helper()
	zone, err := time.LoadLocation(name)
	require.NoError(t, err)
	return zone
}

func TestSunTimesFallOnAskedDate(t *testing.T) {
	observability.NewLocalObserver()

	places := []struct {
		lat, lng float64
		zone     string
	}{
		{17.385, 78.4867, "Asia/Kolkata"},
		{37.4323, -121.9066, "America/Los_Angeles"},
		{-33.87, 151.21, "Australia/Sydney"},
		{51.5074, -0.1278, "Europe/London"},
		{35.6762, 139.6503, "Asia/Tokyo"},
		{40.7128, -74.0060, "America/New_York"},
	}

	for _, p := range places {
		t.Run(p.zone, func(t *testing.T) {
			zone := loadZone(t, p.zone)
			for day := time.Date(2020, 1, 1, 0, 0, 0, 0, zone); day.Year() <= 2035; day = day.AddDate(0, 0, 1) {
				sun, err := CalculateSunTimes(Location{Latitude: p.lat, Longitude: p.lng}, day)
				require.NoError(t, err)
				want := day.Format("2006-01-02")
				require.Equal(t, want, sun.Sunrise.In(zone).Format("2006-01-02"), "sunrise date")
				require.Equal(t, want, sun.Sunset.In(zone).Format("2006-01-02"), "sunset date")
			}
		})
	}
}

func TestJulianDate(t *testing.T) {
	// Initialize observability for testing
	observability.NewLocalObserver()

	tests := []struct {
		name     string
		date     time.Time
		expected float64
		delta    float64
	}{
		{
			name:     "J2000 epoch",
			date:     time.Date(2000, 1, 1, 12, 0, 0, 0, time.UTC),
			expected: 2451545.0,
			delta:    0.5,
		},
		{
			name:     "Random date 2024",
			date:     time.Date(2024, 6, 15, 12, 0, 0, 0, time.UTC),
			expected: 2460476.0,
			delta:    0.5,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			jd := julianDate(tt.date)
			assert.InDelta(t, tt.expected, jd, tt.delta)
		})
	}
}

func TestGetSunriseTime(t *testing.T) {
	// Initialize observability for testing
	observability.NewLocalObserver()

	loc := Location{
		Latitude:  40.7128,
		Longitude: -74.0060,
	}
	date := time.Date(2024, 6, 21, 0, 0, 0, 0, time.UTC)

	sunrise, err := GetSunriseTime(loc, date)
	assert.NoError(t, err)
	assert.NotZero(t, sunrise)
	assert.Equal(t, date.Day(), sunrise.Day())
}

func TestGetSunsetTime(t *testing.T) {
	// Initialize observability for testing
	observability.NewLocalObserver()

	loc := Location{
		Latitude:  40.7128,
		Longitude: -74.0060,
	}
	date := time.Date(2024, 6, 21, 0, 0, 0, 0, loadZone(t, "America/New_York"))

	sunset, err := GetSunsetTime(loc, date)
	assert.NoError(t, err)
	assert.NotZero(t, sunset)
	assert.Equal(t, date.Day(), sunset.In(date.Location()).Day())
}

func TestPolarConditions(t *testing.T) {
	// Initialize observability for testing
	observability.NewLocalObserver()

	tests := []struct {
		name     string
		location Location
		date     time.Time
		desc     string
	}{
		{
			name: "Arctic Summer - Continuous Daylight",
			location: Location{
				Latitude:  71.0, // North of Arctic Circle
				Longitude: 0.0,
			},
			date: time.Date(2024, 6, 21, 0, 0, 0, 0, time.FixedZone("EDT", -4*3600)),
			desc: "Should handle polar day",
		},
		{
			name: "Arctic Winter - Continuous Night",
			location: Location{
				Latitude:  71.0, // North of Arctic Circle
				Longitude: 0.0,
			},
			date: time.Date(2024, 12, 21, 0, 0, 0, 0, time.UTC),
			desc: "Should handle polar night",
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			sunTimes, err := CalculateSunTimes(tt.location, tt.date)
			assert.NoError(t, err)
			assert.NotNil(t, sunTimes)
		})
	}
}

func TestInvalidInputs(t *testing.T) {
	// Initialize observability for testing
	observability.NewLocalObserver()

	tests := []struct {
		name     string
		location Location
		desc     string
	}{
		{
			name: "Valid extreme latitude - North Pole",
			location: Location{
				Latitude:  90.0,
				Longitude: 0.0,
			},
			desc: "Should handle North Pole",
		},
		{
			name: "Valid extreme latitude - South Pole",
			location: Location{
				Latitude:  -90.0,
				Longitude: 0.0,
			},
			desc: "Should handle South Pole",
		},
		{
			name: "Valid extreme longitude - International Date Line East",
			location: Location{
				Latitude:  0.0,
				Longitude: 180.0,
			},
			desc: "Should handle IDL East",
		},
		{
			name: "Valid extreme longitude - International Date Line West",
			location: Location{
				Latitude:  0.0,
				Longitude: -180.0,
			},
			desc: "Should handle IDL West",
		},
	}

	date := time.Date(2024, 3, 20, 0, 0, 0, 0, time.UTC)
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			sunTimes, err := CalculateSunTimes(tt.location, date)
			assert.NoError(t, err)
			assert.NotNil(t, sunTimes)
		})
	}
}

func TestSolarPosition(t *testing.T) {
	// Initialize observability for testing
	observability.NewLocalObserver()

	// 21 March and 24 September are where mean longitude and right ascension are a full turn apart.
	for _, date := range []time.Time{
		time.Date(2024, 6, 21, 0, 0, 0, 0, time.UTC),
		time.Date(2027, 3, 21, 0, 0, 0, 0, time.UTC),
		time.Date(2027, 9, 24, 0, 0, 0, 0, time.UTC),
	} {
		eqTime, decl := solarPosition(julianDate(date))

		// Equation of time should be within reasonable bounds (-20 to +20 minutes)
		assert.Greater(t, eqTime, -20.0, date)
		assert.Less(t, eqTime, 20.0, date)

		// Declination should be within solar bounds (-23.44 to +23.44 degrees in radians)
		assert.Greater(t, decl, -23.44*DegToRad)
		assert.Less(t, decl, 23.44*DegToRad)
	}
}

func TestCalculateRiseSet(t *testing.T) {
	// Initialize observability for testing
	observability.NewLocalObserver()

	tests := []struct {
		name      string
		latitude  float64
		longitude float64
		jd        float64
		eqTime    float64
		decl      float64
	}{
		{
			name:      "Equator test",
			latitude:  0.0,
			longitude: 0.0,
			jd:        2451545.0,
			eqTime:    0.0,
			decl:      0.0,
		},
		{
			name:      "Mid-latitude test",
			latitude:  45.0,
			longitude: 0.0,
			jd:        2451545.0,
			eqTime:    0.0,
			decl:      10.0 * DegToRad,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			sunrise, sunset := calculateRiseSet(tt.latitude, tt.longitude, tt.jd, tt.eqTime, tt.decl)

			// Basic sanity checks
			assert.GreaterOrEqual(t, sunrise, 0.0)
			assert.LessOrEqual(t, sunrise, 1440.0) // 24 hours in minutes
			assert.GreaterOrEqual(t, sunset, 0.0)
			assert.LessOrEqual(t, sunset, 1440.0)

			// Sunset should be after sunrise for normal conditions
			if sunrise > 0 && sunset < 1440 {
				assert.Greater(t, sunset, sunrise)
			}
		})
	}
}
