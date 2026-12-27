package astronomy

import (
	"context"
	"fmt"
	"testing"
	"time"

	"github.com/naren-m/panchangam/astronomy/ephemeris"
)

var hyderabad = Location{Latitude: 17.385, Longitude: 78.4867}

func hyderabadTime(t *testing.T, value string) time.Time {
	t.Helper()
	ist, err := time.LoadLocation("Asia/Kolkata")
	if err != nil {
		t.Fatal(err)
	}
	parsed, err := time.ParseInLocation("2006-01-02 15:04", value, ist)
	if err != nil {
		t.Fatal(err)
	}
	return parsed
}

func newTestEphemerisManager() *ephemeris.Manager {
	return ephemeris.NewManager(ephemeris.NewSwissProvider(), nil, ephemeris.NewMemoryCache(1000, time.Hour))
}

func TestNewFestivalCalendar(t *testing.T) {
	fc := NewFestivalCalendar()

	if fc == nil {
		t.Fatal("Festival calendar should not be nil")
	}

	if len(fc.fixedFestivals) == 0 {
		t.Error("Fixed festivals should be initialized")
	}

	if len(fc.lunarFestivals) == 0 {
		t.Error("Lunar festivals should be initialized")
	}
}

func TestGetFestivalsForDate(t *testing.T) {
	fc := NewFestivalCalendar()
	ctx := context.Background()

	testCases := []struct {
		name        string
		date        time.Time
		tithiNumber int
		expectCount int
		expectNames []string
	}{
		{
			name:        "Republic Day",
			date:        time.Date(2024, 1, 26, 0, 0, 0, 0, time.UTC),
			tithiNumber: 15,
			expectCount: 2, // Republic Day + Purnima
			expectNames: []string{"Republic Day", "Purnima"},
		},
		{
			name:        "Independence Day",
			date:        time.Date(2024, 8, 15, 0, 0, 0, 0, time.UTC),
			tithiNumber: 10,
			expectCount: 1,
			expectNames: []string{"Independence Day"},
		},
		{
			name:        "Ekadashi",
			date:        time.Date(2024, 5, 15, 0, 0, 0, 0, time.UTC),
			tithiNumber: 11,
			expectCount: 1,
			expectNames: []string{"Ekadashi"},
		},
		{
			name:        "Purnima (Full Moon)",
			date:        time.Date(2024, 8, 19, 0, 0, 0, 0, time.UTC),
			tithiNumber: 15,
			expectCount: 1,
			expectNames: []string{"Purnima"},
		},
		{
			name:        "Amavasya (New Moon)",
			date:        time.Date(2024, 10, 31, 0, 0, 0, 0, time.UTC),
			tithiNumber: 30,
			expectCount: 1,
			expectNames: []string{"Amavasya"},
		},
		{
			name:        "Regular day with no festivals",
			date:        time.Date(2024, 3, 10, 0, 0, 0, 0, time.UTC),
			tithiNumber: 5,
			expectCount: 0,
			expectNames: []string{},
		},
	}

	for _, tc := range testCases {
		t.Run(tc.name, func(t *testing.T) {
			festivals, err := fc.GetFestivalsForDate(ctx, tc.date, hyderabad, tc.tithiNumber)
			if err != nil {
				t.Fatalf("Failed to get festivals for date: %v", err)
			}

			if len(festivals) != tc.expectCount {
				t.Errorf("Expected %d festivals, got %d", tc.expectCount, len(festivals))
				for i, f := range festivals {
					t.Logf("Festival %d: %s", i, f.Name)
				}
			}

			// Check if expected festival names are present
			for _, expectedName := range tc.expectNames {
				found := false
				for _, festival := range festivals {
					if festival.Name == expectedName {
						found = true
						break
					}
				}
				if !found {
					t.Errorf("Expected festival '%s' not found", expectedName)
				}
			}
		})
	}
}

func TestGetSeasonalFestivals(t *testing.T) {
	fc := NewFestivalCalendar()

	testCases := []struct {
		name       string
		date       time.Time
		expectName string
		shouldFind bool
	}{
		{
			name:       "Spring Equinox",
			date:       time.Date(2024, 3, 20, 0, 0, 0, 0, time.UTC),
			expectName: "Spring Equinox",
			shouldFind: true,
		},
		{
			name:       "Day after the Spring Equinox",
			date:       time.Date(2024, 3, 21, 0, 0, 0, 0, time.UTC),
			expectName: "",
			shouldFind: false,
		},
		{
			name:       "Summer Solstice",
			date:       time.Date(2024, 6, 20, 0, 0, 0, 0, time.UTC),
			expectName: "Summer Solstice",
			shouldFind: true,
		},
		{
			name:       "Day after the Summer Solstice",
			date:       time.Date(2024, 6, 21, 0, 0, 0, 0, time.UTC),
			expectName: "",
			shouldFind: false,
		},
		{
			name:       "Autumn Equinox",
			date:       time.Date(2024, 9, 22, 0, 0, 0, 0, time.UTC),
			expectName: "Autumn Equinox",
			shouldFind: true,
		},
		{
			name:       "Day after the Autumn Equinox",
			date:       time.Date(2024, 9, 23, 0, 0, 0, 0, time.UTC),
			expectName: "",
			shouldFind: false,
		},
		{
			name:       "Winter Solstice",
			date:       time.Date(2024, 12, 21, 0, 0, 0, 0, time.UTC),
			expectName: "Winter Solstice",
			shouldFind: true,
		},
		{
			name:       "Day before the Winter Solstice",
			date:       time.Date(2024, 12, 20, 0, 0, 0, 0, time.UTC),
			expectName: "",
			shouldFind: false,
		},
		{
			name:       "Regular day",
			date:       time.Date(2024, 5, 15, 0, 0, 0, 0, time.UTC),
			expectName: "",
			shouldFind: false,
		},
	}

	for _, tc := range testCases {
		t.Run(tc.name, func(t *testing.T) {
			festivals := fc.getSeasonalFestivals(tc.date)

			if tc.shouldFind {
				if len(festivals) == 0 {
					t.Errorf("Expected to find seasonal festival, but got none")
					return
				}

				found := false
				for _, festival := range festivals {
					if festival.Name == tc.expectName {
						found = true

						// Validate festival details
						if festival.Type != "seasonal" {
							t.Errorf("Expected seasonal festival type, got %s", festival.Type)
						}

						if festival.Significance == "" {
							t.Error("Festival should have significance")
						}

						if len(festival.Observances) == 0 {
							t.Error("Festival should have observances")
						}

						break
					}
				}

				if !found {
					t.Errorf("Expected to find festival '%s'", tc.expectName)
				}
			} else {
				if len(festivals) > 0 {
					t.Errorf("Expected no seasonal festivals, but found %d", len(festivals))
				}
			}
		})
	}
}

func TestGetFestivalNamesForDate(t *testing.T) {
	ctx := context.Background()

	// Test Republic Day
	date := time.Date(2024, 1, 26, 0, 0, 0, 0, time.UTC)
	names, err := GetFestivalNamesForDate(ctx, nil, date, hyderabad, 15)

	if err != nil {
		t.Fatalf("Failed to get festival names: %v", err)
	}

	if len(names) == 0 {
		t.Error("Should find festivals on Republic Day")
	}

	found := false
	for _, name := range names {
		if name == "Republic Day" {
			found = true
			break
		}
	}

	if !found {
		t.Error("Should find Republic Day")
	}

	t.Logf("Festivals on %s: %v", date.Format("2006-01-02"), names)
}

func TestFestivalTypes(t *testing.T) {
	fc := NewFestivalCalendar()
	ctx := context.Background()

	// Test that all festivals have valid types
	validTypes := map[string]bool{
		"major":    true,
		"minor":    true,
		"national": true,
		"regional": true,
		"seasonal": true,
	}

	// Test a few dates
	dates := []time.Time{
		time.Date(2024, 1, 26, 0, 0, 0, 0, time.UTC), // Republic Day
		time.Date(2024, 5, 15, 0, 0, 0, 0, time.UTC), // Ekadashi
		time.Date(2024, 6, 20, 0, 0, 0, 0, time.UTC), // Summer Solstice
	}

	for _, date := range dates {
		festivals, err := fc.GetFestivalsForDate(ctx, date, hyderabad, 11)
		if err != nil {
			t.Fatalf("Failed to get festivals: %v", err)
		}

		for _, festival := range festivals {
			if !validTypes[festival.Type] {
				t.Errorf("Invalid festival type '%s' for festival '%s'",
					festival.Type, festival.Name)
			}

			if festival.Name == "" {
				t.Error("Festival name should not be empty")
			}

			if festival.Significance == "" {
				t.Errorf("Festival '%s' should have significance", festival.Name)
			}
		}
	}
}

func BenchmarkGetFestivalsForDate(b *testing.B) {
	fc := NewFestivalCalendar()
	ctx := context.Background()
	date := time.Date(2024, 1, 26, 0, 0, 0, 0, time.UTC)

	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		_, err := fc.GetFestivalsForDate(ctx, date, hyderabad, 15)
		if err != nil {
			b.Fatalf("Benchmark failed: %v", err)
		}
	}
}

// Lunar-month names and Diwali placement, using the 2026 Swiss Ephemeris table from #148.
func TestLunarFestivals2026(t *testing.T) {
	fc := NewFestivalCalendarWithEphemeris(newTestEphemerisManager())
	tc := NewTithiCalculator(newTestEphemerisManager())
	ctx := context.Background()

	cases := []struct {
		name    string
		day     string // civil day, sunrise tithi is looked up
		want    string
		notWant string
	}{
		{"Magha Purnima", "2026-02-01", "Magha Purnima", ""},
		{"Phalguna Purnima", "2026-03-03", "Phalguna Purnima", ""},
		{"Chaitra Purnima", "2026-04-02", "Chaitra Purnima", ""},
		{"Vaishakha Purnima", "2026-05-01", "Vaishakha Purnima", ""},
		{"Adhika Jyeshtha Purnima", "2026-05-31", "Adhika Jyeshtha Purnima", ""},
		{"Jyeshtha Purnima", "2026-06-29", "Jyeshtha Purnima", ""},
		{"Ashadha Purnima", "2026-07-29", "Ashadha Purnima", ""},
		{"Shravana Purnima", "2026-08-28", "Shravana Purnima", ""},
		{"Bhadrapada Purnima", "2026-09-26", "Bhadrapada Purnima", ""},
		{"Ashwin Purnima", "2026-10-26", "Ashwin Purnima", ""},
		{"Kartik Purnima", "2026-11-24", "Kartik Purnima", ""},
		{"Margashirsha Purnima", "2026-12-24", "Margashirsha Purnima", ""},
		{"Diwali on Nov 8", "2026-11-08", "Diwali", ""},
		{"Diwali on first Amavasya evening 2024", "2024-10-31", "Diwali", ""},
		{"no second Diwali 2024", "2024-11-01", "", "Diwali"},
		{"Diwali on first Amavasya evening 2025", "2025-10-20", "Diwali", ""},
		{"no second Diwali 2025", "2025-10-21", "", "Diwali"},
		// 2025 dates at Hyderabad (issue #31), from Drik Panchang.
		{"Hanuman Jayanti 2025", "2025-04-12", "Hanuman Jayanti", ""},
		{"Durga Ashtami 2025", "2025-09-30", "Durga Ashtami", ""},
		{"Dhanteras 2025", "2025-10-18", "Dhanteras", ""},
		{"Govardhan Puja 2025", "2025-10-22", "Govardhan Puja", ""},
		{"Bhai Dooj 2025", "2025-10-23", "Bhai Dooj", ""},
		{"no Diwali on Oct 10", "2026-10-10", "", "Diwali"},
		{"no Diwali on Nov 9", "2026-11-09", "", "Diwali"},
		{"Ashwin Amavasya named for its month", "2026-11-09", "Ashwin Amavasya", "Diwali Amavasya"},
		{"Krishna Ekadashi", "2026-12-04", "Kartik Utpanna Ekadashi", ""},
		{"Shukla Ekadashi", "2026-11-21", "Kartik Devutthana Ekadashi", ""},
	}

	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			day := hyderabadTime(t, c.day+" 00:00")
			sun, err := CalculateSunTimesWithContext(ctx, hyderabad, day)
			if err != nil {
				t.Fatal(err)
			}
			tithi, err := tc.GetTithiForTimeWithCalendarSystem(ctx, sun.Sunrise, "Purnimanta")
			if err != nil {
				t.Fatal(err)
			}
			festivals, err := fc.GetFestivalsForDate(ctx, day, hyderabad, tithi.Number)
			if err != nil {
				t.Fatal(err)
			}
			var names []string
			for _, f := range festivals {
				names = append(names, f.Name)
			}
			has := func(n string) bool {
				for _, x := range names {
					if x == n {
						return true
					}
				}
				return false
			}
			if c.want != "" && !has(c.want) {
				t.Errorf("want %q in %v (sunrise tithi %d)", c.want, names, tithi.Number)
			}
			if c.notWant != "" && has(c.notWant) {
				t.Errorf("did not want %q in %v", c.notWant, names)
			}
		})
	}

	// Amavasya can fall between two sunsets; Diwali must still show exactly once.
	for _, year := range []int{2036, 2037} {
		t.Run(fmt.Sprintf("exactly one Diwali in %d", year), func(t *testing.T) {
			count := 0
			for day := hyderabadTime(t, fmt.Sprintf("%d-10-10 00:00", year)); day.Before(hyderabadTime(t, fmt.Sprintf("%d-11-21 00:00", year))); day = day.AddDate(0, 0, 1) {
				tithi := 1 // only the sunset rule is under test; the lunar-festival path is not needed
				festivals, err := fc.GetFestivalsForDate(ctx, day, hyderabad, tithi)
				if err != nil {
					t.Fatal(err)
				}
				for _, f := range festivals {
					if f.Name == "Diwali" {
						count++
					}
				}
			}
			if count != 1 {
				t.Errorf("Diwali shown %d times in Oct-Nov %d, want 1", count, year)
			}
		})
	}
}
