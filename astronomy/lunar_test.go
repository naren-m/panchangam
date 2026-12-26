package astronomy

import (
	"context"
	"errors"
	"math"
	"strings"
	"testing"
	"time"

	"github.com/naren-m/panchangam/astronomy/ephemeris"
	"github.com/stretchr/testify/mock"
)

func TestCalculateLunarTimes(t *testing.T) {
	// Test location: Bangalore, India
	loc := Location{
		Latitude:  12.9716,
		Longitude: 77.5946,
	}

	// Test date: January 15, 2024
	date := time.Date(2024, 1, 15, 0, 0, 0, 0, time.UTC)

	lunarTimes, err := CalculateLunarTimes(loc, date)
	if err != nil {
		t.Fatalf("Failed to calculate lunar times: %v", err)
	}

	if lunarTimes == nil {
		t.Fatal("Lunar times should not be nil")
	}

	// Basic validation - moonrise and moonset should be different times
	if lunarTimes.Moonrise.Equal(lunarTimes.Moonset) {
		t.Error("Moonrise and moonset should be different times")
	}

	// Check that times are reasonable (within 24 hours of the input date)
	dayStart := time.Date(2024, 1, 15, 0, 0, 0, 0, date.Location())
	dayEnd := dayStart.Add(48 * time.Hour) // Allow for next day

	if lunarTimes.Moonrise.Before(dayStart) || lunarTimes.Moonrise.After(dayEnd) {
		t.Errorf("Moonrise time %v is outside reasonable range [%v, %v]",
			lunarTimes.Moonrise, dayStart, dayEnd)
	}

	if lunarTimes.Moonset.Before(dayStart) || lunarTimes.Moonset.After(dayEnd) {
		t.Errorf("Moonset time %v is outside reasonable range [%v, %v]",
			lunarTimes.Moonset, dayStart, dayEnd)
	}

	t.Logf("Moonrise: %s", lunarTimes.Moonrise.Format("15:04:05"))
	t.Logf("Moonset: %s", lunarTimes.Moonset.Format("15:04:05"))
	t.Logf("Is Visible: %t", lunarTimes.IsVisible)
}

func TestCalculateLunarTimesWithContext(t *testing.T) {
	ctx := context.Background()

	// Test location: New York, USA
	loc := Location{
		Latitude:  40.7128,
		Longitude: -74.0060,
	}

	// Test date: June 21, 2024 (Summer solstice)
	date := time.Date(2024, 6, 21, 0, 0, 0, 0, time.UTC)

	lunarTimes, err := CalculateLunarTimesWithContext(ctx, loc, date)
	if err != nil {
		t.Fatalf("Failed to calculate lunar times with context: %v", err)
	}

	if lunarTimes == nil {
		t.Fatal("Lunar times should not be nil")
	}

	t.Logf("NYC Moonrise: %s", lunarTimes.Moonrise.Format("15:04:05"))
	t.Logf("NYC Moonset: %s", lunarTimes.Moonset.Format("15:04:05"))
	t.Logf("NYC Is Visible: %t", lunarTimes.IsVisible)
}

// Reference: PyEphem (issue #176). Dates are local panchangam days in 2026.
func TestCalculateLunarPhase(t *testing.T) {
	hyd := Location{Latitude: 17.385, Longitude: 78.4867}
	milpitas := Location{Latitude: 37.4323, Longitude: -121.8996}

	type day struct {
		name         string
		illumination float64
	}
	cases := []struct {
		place     string
		loc       Location
		zone      string
		full, new string
		days      map[string]day
	}{
		{"Hyderabad", hyd, "Asia/Kolkata",
			"01-03 02-01 03-03 04-02 05-01 05-31 06-29 07-29 08-28 09-26 10-26 11-24 12-24",
			"01-18 02-17 03-19 04-17 05-16 06-15 07-14 08-12 09-11 10-10 11-09 12-08",
			map[string]day{
				"07-01": {"Waning Gibbous", 99.0},
				"12-24": {"Full Moon", 99.9},
				"12-26": {"Waning Gibbous", 94.1},
			}},
		{"Milpitas", milpitas, "America/Los_Angeles",
			"01-02 02-01 03-02 04-01 05-01 05-30 06-29 07-29 08-27 09-26 10-25 11-23 12-23",
			"01-18 02-16 03-18 04-16 05-16 06-14 07-13 08-12 09-10 10-10 11-08 12-08",
			nil},
	}

	ctx := context.Background()
	m := newTestEphemerisManager()
	// The name that must follow each named day, so that no moment is skipped or named twice.
	following := map[string]string{"New Moon": "First Quarter", "First Quarter": "Full Moon", "Full Moon": "Last Quarter", "Last Quarter": "New Moon"}

	for _, c := range cases {
		t.Run(c.place, func(t *testing.T) {
			zone, err := time.LoadLocation(c.zone)
			if err != nil {
				t.Fatal(err)
			}
			named := map[string][]string{}
			last := ""
			for d := time.Date(2026, 1, 1, 0, 0, 0, 0, zone); d.Year() == 2026; d = d.AddDate(0, 0, 1) {
				sun, err := CalculateSunTimesWithContext(ctx, c.loc, d)
				if err != nil {
					t.Fatal(err)
				}
				next, err := CalculateSunTimesWithContext(ctx, c.loc, d.AddDate(0, 0, 1))
				if err != nil {
					t.Fatal(err)
				}
				phase, err := CalculateLunarPhaseWithContext(ctx, m, sun.Sunrise, next.Sunrise)
				if err != nil {
					t.Fatal(err)
				}
				key := d.Format("01-02")
				if _, moment := following[phase.Name]; moment {
					if last != "" && phase.Name != following[last] {
						t.Errorf("%s is %s, but the moment after %s is %s", key, phase.Name, last, following[last])
					}
					last = phase.Name
					named[phase.Name] = append(named[phase.Name], key)
					// On a named day the next phase is that day's moment.
					if phase.NextPhase.Before(sun.Sunrise) || !phase.NextPhase.Before(next.Sunrise) {
						t.Errorf("%s %s: next phase %s is outside the day", key, phase.Name, phase.NextPhase)
					}
				}
				if !phase.NextPhase.After(sun.Sunrise) || phase.NextPhase.Sub(sun.Sunrise) > 9*24*time.Hour {
					t.Errorf("%s: next phase %s is not within the coming quarter", key, phase.NextPhase)
				}
				if want, ok := c.days[key]; ok {
					if phase.Name != want.name {
						t.Errorf("%s: name %q, want %q", key, phase.Name, want.name)
					}
					if math.Abs(phase.Illumination-want.illumination) > 0.5 {
						t.Errorf("%s: illumination %.1f, want %.1f", key, phase.Illumination, want.illumination)
					}
				}
			}
			for name, want := range map[string]string{"Full Moon": c.full, "New Moon": c.new} {
				if got := strings.Join(named[name], " "); got != want {
					t.Errorf("%s days:\n got %s\nwant %s", name, got, want)
				}
			}
		})
	}

	t.Run("no positions, no phase", func(t *testing.T) {
		provider := &MockEphemerisProvider{}
		provider.On("GetPlanetaryPositions", mock.Anything, mock.Anything).
			Return((*ephemeris.PlanetaryPositions)(nil), errors.New("ephemeris down"))
		provider.On("IsAvailable", mock.Anything).Return(true)
		provider.On("GetProviderName").Return("mock")
		provider.On("GetVersion").Return("test")
		broken := ephemeris.NewManager(provider, nil, ephemeris.NewMemoryCache(10, time.Hour))
		sunrise := time.Date(2026, 12, 24, 1, 0, 0, 0, time.UTC)

		phase, err := CalculateLunarPhaseWithContext(ctx, broken, sunrise, sunrise.Add(24*time.Hour))
		if err == nil || phase != nil {
			t.Errorf("got phase %v and error %v, want no phase and an error", phase, err)
		}
	})
}

func TestGetMoonriseTime(t *testing.T) {
	// Test location: London, UK
	loc := Location{
		Latitude:  51.5074,
		Longitude: -0.1278,
	}

	// Test date: December 21, 2024 (Winter solstice)
	date := time.Date(2024, 12, 21, 0, 0, 0, 0, time.UTC)

	moonrise, err := GetMoonriseTime(loc, date)
	if err != nil {
		t.Fatalf("Failed to get moonrise time: %v", err)
	}

	// Check that moonrise time is reasonable
	if moonrise.IsZero() {
		t.Error("Moonrise time should not be zero")
	}

	t.Logf("London Moonrise: %s", moonrise.Format("15:04:05"))
}

func TestGetMoonsetTime(t *testing.T) {
	// Test location: Tokyo, Japan
	loc := Location{
		Latitude:  35.6762,
		Longitude: 139.6503,
	}

	// Test date: March 21, 2024 (Spring equinox)
	date := time.Date(2024, 3, 21, 0, 0, 0, 0, time.UTC)

	moonset, err := GetMoonsetTime(loc, date)
	if err != nil {
		t.Fatalf("Failed to get moonset time: %v", err)
	}

	// Check that moonset time is reasonable
	if moonset.IsZero() {
		t.Error("Moonset time should not be zero")
	}

	t.Logf("Tokyo Moonset: %s", moonset.Format("15:04:05"))
}

func TestLunarTimesMultipleLocations(t *testing.T) {
	testCases := []struct {
		name string
		loc  Location
		date time.Time
	}{
		{
			name: "Mumbai, India",
			loc:  Location{Latitude: 19.0760, Longitude: 72.8777},
			date: time.Date(2024, 4, 15, 0, 0, 0, 0, time.UTC),
		},
		{
			name: "Sydney, Australia",
			loc:  Location{Latitude: -33.8688, Longitude: 151.2093},
			date: time.Date(2024, 7, 15, 0, 0, 0, 0, time.UTC),
		},
		{
			name: "São Paulo, Brazil",
			loc:  Location{Latitude: -23.5505, Longitude: -46.6333},
			date: time.Date(2024, 10, 15, 0, 0, 0, 0, time.UTC),
		},
	}

	for _, tc := range testCases {
		t.Run(tc.name, func(t *testing.T) {
			lunarTimes, err := CalculateLunarTimes(tc.loc, tc.date)
			if err != nil {
				t.Fatalf("Failed to calculate lunar times for %s: %v", tc.name, err)
			}

			if lunarTimes == nil {
				t.Fatalf("Lunar times should not be nil for %s", tc.name)
			}

			t.Logf("%s Moonrise: %s", tc.name, lunarTimes.Moonrise.Format("15:04:05"))
			t.Logf("%s Moonset: %s", tc.name, lunarTimes.Moonset.Format("15:04:05"))
			t.Logf("%s Is Visible: %t", tc.name, lunarTimes.IsVisible)
		})
	}
}

func TestPolarRegions(t *testing.T) {
	// Test polar region where moon behavior might be different
	polarLoc := Location{
		Latitude:  78.9167, // Longyearbyen, Svalbard
		Longitude: 11.9500,
	}

	// Test during polar winter
	date := time.Date(2024, 1, 15, 0, 0, 0, 0, time.UTC)

	lunarTimes, err := CalculateLunarTimes(polarLoc, date)
	if err != nil {
		t.Fatalf("Failed to calculate lunar times for polar region: %v", err)
	}

	if lunarTimes == nil {
		t.Fatal("Lunar times should not be nil for polar region")
	}

	t.Logf("Polar Region Moonrise: %s", lunarTimes.Moonrise.Format("15:04:05"))
	t.Logf("Polar Region Moonset: %s", lunarTimes.Moonset.Format("15:04:05"))
	t.Logf("Polar Region Is Visible: %t", lunarTimes.IsVisible)
}

func BenchmarkCalculateLunarTimes(b *testing.B) {
	loc := Location{
		Latitude:  12.9716,
		Longitude: 77.5946,
	}
	date := time.Date(2024, 1, 15, 0, 0, 0, 0, time.UTC)

	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		_, err := CalculateLunarTimes(loc, date)
		if err != nil {
			b.Fatalf("Benchmark failed: %v", err)
		}
	}
}

func TestLunarTimesSwissEphemerisReference(t *testing.T) {
	cities := map[string]struct {
		loc Location
		tz  string
	}{
		"Hyderabad": {Location{Latitude: 17.385, Longitude: 78.4867}, "Asia/Kolkata"},
		"San Jose":  {Location{Latitude: 37.3382, Longitude: -121.8863}, "America/Los_Angeles"},
		"London":    {Location{Latitude: 51.5074, Longitude: -0.1278}, "Europe/London"},
	}
	rows := []struct{ city, date, rise, set string }{
		{"Hyderabad", "2026-01-03", "17:52", "06:36"},
		{"Hyderabad", "2026-06-08", "00:04", "12:09"},
		{"Hyderabad", "2026-09-18", "12:16", "23:21"},
		{"Hyderabad", "2026-12-25", "19:20", "07:54"},
		{"San Jose", "2026-01-03", "17:29", "07:57"},
		{"San Jose", "2026-06-08", "01:23", "13:27"},
		{"San Jose", "2026-09-18", "14:36", "23:42"},
		{"San Jose", "2026-12-25", "19:08", "09:03"},
		{"London", "2026-01-03", "15:48", "08:42"},
		{"London", "2026-06-08", "01:20", "12:51"},
		{"London", "2026-09-18", "15:27", "22:02"},
		{"London", "2026-12-25", "17:39", "09:39"},
	}
	for _, r := range rows {
		t.Run(r.city+" "+r.date, func(t *testing.T) {
			c := cities[r.city]
			zone, err := time.LoadLocation(c.tz)
			if err != nil {
				t.Fatalf("load %s: %v", c.tz, err)
			}
			day, _ := time.ParseInLocation("2006-01-02", r.date, zone)
			lt, err := CalculateLunarTimes(c.loc, day)
			if err != nil {
				t.Fatal(err)
			}
			for _, e := range []struct {
				name string
				has  bool
				got  time.Time
				want string
			}{{"moonrise", lt.HasMoonrise, lt.Moonrise, r.rise}, {"moonset", lt.HasMoonset, lt.Moonset, r.set}} {
				if !e.has {
					t.Errorf("%s missing, want %s", e.name, e.want)
					continue
				}
				want, _ := time.ParseInLocation("2006-01-02 15:04", r.date+" "+e.want, zone)
				if d := e.got.Sub(want); d < -5*time.Minute || d > 5*time.Minute {
					t.Errorf("%s = %s, want %s (off %v)", e.name, e.got.Format("15:04"), e.want, d)
				}
			}
		})
	}
}

func TestLunarTimesDayWithoutMoonrise(t *testing.T) {
	loc := Location{Latitude: 17.385, Longitude: 78.4867}
	zone := time.FixedZone("IST", 5*3600+1800)
	start := time.Date(2026, 1, 1, 0, 0, 0, 0, zone)
	found := false
	for i := 0; i < 40 && !found; i++ {
		lt, err := CalculateLunarTimes(loc, start.AddDate(0, 0, i))
		if err != nil {
			t.Fatal(err)
		}
		if lt.HasMoonrise {
			continue
		}
		found = true
		if !lt.Moonrise.IsZero() {
			t.Errorf("no moonrise but Moonrise = %v", lt.Moonrise)
		}
		if !lt.HasMoonset {
			t.Errorf("day without moonrise should still have a moonset at this latitude")
		}
	}
	if !found {
		t.Fatal("no day without moonrise in 40 days")
	}
}
