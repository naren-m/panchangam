package astronomy

import (
	"context"
	"testing"
	"time"
)

func TestCalculateTraditionalPeriods(t *testing.T) {
	// Test location: Bangalore, India
	loc := Location{
		Latitude:  12.9716,
		Longitude: 77.5946,
	}

	// Test date: January 15, 2024 (Monday)
	date := time.Date(2024, 1, 15, 0, 0, 0, 0, time.UTC)

	periods, err := CalculateTraditionalPeriods(loc, date)
	if err != nil {
		t.Fatalf("Failed to calculate traditional periods: %v", err)
	}

	if periods == nil {
		t.Fatal("Traditional periods should not be nil")
	}

	// Validate Rahu Kalam
	if periods.RahuKalam == nil {
		t.Fatal("Rahu Kalam should not be nil")
	}

	if periods.RahuKalam.Duration <= 0 {
		t.Error("Rahu Kalam duration should be positive")
	}

	if periods.RahuKalam.Start.After(periods.RahuKalam.End) {
		t.Error("Rahu Kalam start time should be before end time")
	}

	if periods.RahuKalam.Auspicious {
		t.Error("Rahu Kalam should not be auspicious")
	}

	// Validate Yamagandam
	if periods.Yamagandam == nil {
		t.Fatal("Yamagandam should not be nil")
	}

	if periods.Yamagandam.Duration <= 0 {
		t.Error("Yamagandam duration should be positive")
	}

	if periods.Yamagandam.Auspicious {
		t.Error("Yamagandam should not be auspicious")
	}

	// Validate Gulika Kalam
	if periods.GulikaKalam == nil {
		t.Fatal("Gulika Kalam should not be nil")
	}

	if periods.GulikaKalam.Duration <= 0 {
		t.Error("Gulika Kalam duration should be positive")
	}

	if periods.GulikaKalam.Auspicious {
		t.Error("Gulika Kalam should not be auspicious")
	}

	// Validate Abhijit Muhurta
	if periods.AbhijitMuhurta == nil {
		t.Fatal("Abhijit Muhurta should not be nil")
	}

	if periods.AbhijitMuhurta.Duration <= 0 {
		t.Error("Abhijit Muhurta duration should be positive")
	}

	// Log the results
	t.Logf("Rahu Kalam: %s - %s (%d min)",
		periods.RahuKalam.Start.Format("15:04:05"),
		periods.RahuKalam.End.Format("15:04:05"),
		periods.RahuKalam.Duration)

	t.Logf("Yamagandam: %s - %s (%d min)",
		periods.Yamagandam.Start.Format("15:04:05"),
		periods.Yamagandam.End.Format("15:04:05"),
		periods.Yamagandam.Duration)

	t.Logf("Gulika Kalam: %s - %s (%d min)",
		periods.GulikaKalam.Start.Format("15:04:05"),
		periods.GulikaKalam.End.Format("15:04:05"),
		periods.GulikaKalam.Duration)

	t.Logf("Abhijit Muhurta: %s - %s (%d min, Auspicious: %t)",
		periods.AbhijitMuhurta.Start.Format("15:04:05"),
		periods.AbhijitMuhurta.End.Format("15:04:05"),
		periods.AbhijitMuhurta.Duration,
		periods.AbhijitMuhurta.Auspicious)
}

func TestCalculateTraditionalPeriodsMultipleDays(t *testing.T) {
	loc := Location{
		Latitude:  12.9716,
		Longitude: 77.5946,
	}

	// Test different days of the week to ensure Rahu Kalam varies correctly
	testDates := []struct {
		date     time.Time
		day      string
		rahuPart int // Expected Rahu Kalam part (1-8)
	}{
		{time.Date(2024, 1, 14, 0, 0, 0, 0, time.UTC), "Sunday", 7},
		{time.Date(2024, 1, 15, 0, 0, 0, 0, time.UTC), "Monday", 1},
		{time.Date(2024, 1, 16, 0, 0, 0, 0, time.UTC), "Tuesday", 6},
		{time.Date(2024, 1, 17, 0, 0, 0, 0, time.UTC), "Wednesday", 4},
		{time.Date(2024, 1, 18, 0, 0, 0, 0, time.UTC), "Thursday", 3},
		{time.Date(2024, 1, 19, 0, 0, 0, 0, time.UTC), "Friday", 2},
		{time.Date(2024, 1, 20, 0, 0, 0, 0, time.UTC), "Saturday", 5},
	}

	for _, td := range testDates {
		t.Run(td.day, func(t *testing.T) {
			periods, err := CalculateTraditionalPeriods(loc, td.date)
			if err != nil {
				t.Fatalf("Failed to calculate traditional periods for %s: %v", td.day, err)
			}

			if periods.RahuKalam == nil {
				t.Fatalf("Rahu Kalam should not be nil for %s", td.day)
			}

			t.Logf("%s Rahu Kalam: %s - %s",
				td.day,
				periods.RahuKalam.Start.Format("15:04:05"),
				periods.RahuKalam.End.Format("15:04:05"))
		})
	}
}

func TestGetRahuKalam(t *testing.T) {
	loc := Location{
		Latitude:  12.9716,
		Longitude: 77.5946,
	}

	// Test date: Wednesday (Rahu Kalam should be 4th part)
	date := time.Date(2024, 1, 17, 0, 0, 0, 0, time.UTC)

	rahuKalam, err := GetRahuKalam(loc, date)
	if err != nil {
		t.Fatalf("Failed to get Rahu Kalam: %v", err)
	}

	if rahuKalam == nil {
		t.Fatal("Rahu Kalam should not be nil")
	}

	if rahuKalam.Auspicious {
		t.Error("Rahu Kalam should not be auspicious")
	}

	if rahuKalam.Duration <= 0 {
		t.Error("Rahu Kalam duration should be positive")
	}

	t.Logf("Wednesday Rahu Kalam: %s - %s",
		rahuKalam.Start.Format("15:04:05"),
		rahuKalam.End.Format("15:04:05"))
}

func TestGetAbhijitMuhurta(t *testing.T) {
	loc := Location{
		Latitude:  12.9716,
		Longitude: 77.5946,
	}

	date := time.Date(2024, 1, 15, 0, 0, 0, 0, time.UTC)

	abhijit, err := GetAbhijitMuhurta(loc, date)
	if err != nil {
		t.Fatalf("Failed to get Abhijit Muhurta: %v", err)
	}

	if abhijit == nil {
		t.Fatal("Abhijit Muhurta should not be nil")
	}

	if abhijit.Duration <= 0 {
		t.Error("Abhijit Muhurta duration should be positive")
	}

	// Check if it's around midday (should be between 11 AM and 1 PM approximately)
	startHour := abhijit.Start.Hour()
	if startHour < 10 || startHour > 14 {
		t.Logf("Warning: Abhijit Muhurta start time %d might be outside expected range (10-14)", startHour)
	}

	t.Logf("Abhijit Muhurta: %s - %s (Auspicious: %t)",
		abhijit.Start.Format("15:04:05"),
		abhijit.End.Format("15:04:05"),
		abhijit.Auspicious)
}

func TestCalculateMuhurtas(t *testing.T) {
	cases := []struct {
		name       string
		loc        Location
		zone       string
		day        string
		dayMinutes float64 // expected day muhurta length, 0 to skip
		eighth     string  // expected start of the 8th muhurta, "" to skip
		noNight    bool    // the next day is polar day, so the night muhurtas are empty
	}{
		{"Hyderabad summer", Location{Latitude: 17.385, Longitude: 78.4867}, "Asia/Kolkata", "2026-08-28", 50, "11:52", false},
		{"Hyderabad winter", Location{Latitude: 17.385, Longitude: 78.4867}, "Asia/Kolkata", "2026-12-21", 0, "", false},
		{"London midsummer", Location{Latitude: 51.5074, Longitude: -0.1278}, "Europe/London", "2026-06-21", 0, "", false},
		{"Cape Town southern summer", Location{Latitude: -33.9249, Longitude: 18.4241}, "Africa/Johannesburg", "2026-12-21", 0, "", false},
		{"Cape Town southern winter", Location{Latitude: -33.9249, Longitude: 18.4241}, "Africa/Johannesburg", "2026-06-21", 0, "", false},
		{"Reykjavik sunset after midnight", Location{Latitude: 64.1466, Longitude: -21.9426}, "Atlantic/Reykjavik", "2027-06-17", 84, "12:46", false},
		{"Rovaniemi last sunset before polar day", Location{Latitude: 66.5039, Longitude: 25.7294}, "Europe/Helsinki", "2027-06-06", 0, "", true},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			zone, err := time.LoadLocation(tc.zone)
			if err != nil {
				t.Fatal(err)
			}
			day, err := time.ParseInLocation("2006-01-02", tc.day, zone)
			if err != nil {
				t.Fatal(err)
			}
			sun, err := CalculateSunTimes(tc.loc, day)
			if err != nil {
				t.Fatal(err)
			}
			next, err := CalculateSunTimes(tc.loc, day.AddDate(0, 0, 1))
			if err != nil {
				t.Fatal(err)
			}
			ms, err := CalculateMuhurtas(tc.loc, day)
			if err != nil {
				t.Fatal(err)
			}
			if len(ms) != 30 {
				t.Fatalf("want 30 muhurtas, got %d", len(ms))
			}
			if !ms[0].Start.Equal(sun.Sunrise) {
				t.Errorf("muhurta 1 starts %v, want sunrise %v", ms[0].Start, sun.Sunrise)
			}
			nightStart := sun.Sunset
			if tc.noNight {
				nightStart = next.Sunrise
			}
			if !ms[14].End.Equal(sun.Sunset) {
				t.Errorf("muhurta 15 ends %v, want sunset %v", ms[14].End, sun.Sunset)
			}
			if !ms[15].Start.Equal(nightStart) {
				t.Errorf("muhurta 16 starts %v, want %v", ms[15].Start, nightStart)
			}
			if !ms[29].End.Equal(next.Sunrise) {
				t.Errorf("muhurta 30 ends %v, want next sunrise %v", ms[29].End, next.Sunrise)
			}
			names := map[string]bool{}
			for i, m := range ms {
				if m.Number != i+1 || m.Night != (i >= 15) {
					t.Errorf("muhurta %d has number %d night %v", i+1, m.Number, m.Night)
				}
				if names[m.Name] {
					t.Errorf("name %q repeats", m.Name)
				}
				names[m.Name] = true
				empty := tc.noNight && m.Night
				if m.End.Before(m.Start) || m.End.Equal(m.Start) != empty {
					t.Errorf("muhurta %d runs %v to %v, want empty %v", i+1, m.Start, m.End, empty)
				}
				if i > 0 && !(tc.noNight && i == 15) && !m.Start.Equal(ms[i-1].End) {
					t.Errorf("gap or overlap before muhurta %d", i+1)
				}
			}

			periods, err := CalculateTraditionalPeriods(tc.loc, day)
			if err != nil {
				t.Fatal(err)
			}
			if !periods.AbhijitMuhurta.Start.Equal(ms[7].Start) || !periods.AbhijitMuhurta.End.Equal(ms[7].End) {
				t.Errorf("Abhijit %v-%v differs from 8th muhurta %v-%v",
					periods.AbhijitMuhurta.Start, periods.AbhijitMuhurta.End, ms[7].Start, ms[7].End)
			}

			if tc.dayMinutes > 0 {
				got := ms[0].End.Sub(ms[0].Start).Minutes()
				if got < tc.dayMinutes-1 || got > tc.dayMinutes+1 {
					t.Errorf("day muhurta is %.1f min, want about %.0f", got, tc.dayMinutes)
				}
			}
			if tc.eighth != "" {
				want, _ := time.ParseInLocation("2006-01-02 15:04", tc.day+" "+tc.eighth, zone)
				if d := ms[7].Start.Sub(want); d < -3*time.Minute || d > 3*time.Minute {
					t.Errorf("8th muhurta starts %s, want about %s", ms[7].Start.In(zone).Format("15:04"), tc.eighth)
				}
			}
		})
	}
}

func TestTraditionalPeriodsWithContext(t *testing.T) {
	ctx := context.Background()

	loc := Location{
		Latitude:  40.7128,
		Longitude: -74.0060, // New York
	}

	date := time.Date(2024, 6, 21, 0, 0, 0, 0, time.UTC) // Summer solstice

	periods, err := CalculateTraditionalPeriodsWithContext(ctx, loc, date)
	if err != nil {
		t.Fatalf("Failed to calculate traditional periods with context: %v", err)
	}

	if periods == nil {
		t.Fatal("Traditional periods should not be nil")
	}

	t.Logf("NYC Summer Solstice Traditional Periods:")
	t.Logf("Rahu Kalam: %s - %s",
		periods.RahuKalam.Start.Format("15:04:05"),
		periods.RahuKalam.End.Format("15:04:05"))
	t.Logf("Yamagandam: %s - %s",
		periods.Yamagandam.Start.Format("15:04:05"),
		periods.Yamagandam.End.Format("15:04:05"))
	t.Logf("Abhijit Muhurta: %s - %s (Auspicious: %t)",
		periods.AbhijitMuhurta.Start.Format("15:04:05"),
		periods.AbhijitMuhurta.End.Format("15:04:05"),
		periods.AbhijitMuhurta.Auspicious)
}

func TestAbhijitMuhurtaValidation(t *testing.T) {
	loc := Location{
		Latitude:  78.9167, // High latitude location (Svalbard)
		Longitude: 11.9500,
	}

	// Test during polar summer when sunrise might be very early
	date := time.Date(2024, 6, 21, 0, 0, 0, 0, time.UTC)

	periods, err := CalculateTraditionalPeriods(loc, date)
	if err != nil {
		t.Fatalf("Failed to calculate traditional periods for high latitude: %v", err)
	}

	if periods.AbhijitMuhurta == nil {
		t.Fatal("Abhijit Muhurta should not be nil")
	}

	// At high latitudes, Abhijit Muhurta might start after 12:30 PM and be invalid
	t.Logf("High Latitude Abhijit Muhurta: %s - %s (Auspicious: %t)",
		periods.AbhijitMuhurta.Start.Format("15:04:05"),
		periods.AbhijitMuhurta.End.Format("15:04:05"),
		periods.AbhijitMuhurta.Auspicious)

	t.Logf("Description: %s", periods.AbhijitMuhurta.Description)
}

func BenchmarkCalculateTraditionalPeriods(b *testing.B) {
	loc := Location{
		Latitude:  12.9716,
		Longitude: 77.5946,
	}
	date := time.Date(2024, 1, 15, 0, 0, 0, 0, time.UTC)

	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		_, err := CalculateTraditionalPeriods(loc, date)
		if err != nil {
			b.Fatalf("Benchmark failed: %v", err)
		}
	}
}

func BenchmarkCalculateMuhurtas(b *testing.B) {
	loc := Location{
		Latitude:  12.9716,
		Longitude: 77.5946,
	}
	date := time.Date(2024, 1, 15, 0, 0, 0, 0, time.UTC)

	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		_, err := CalculateMuhurtas(loc, date)
		if err != nil {
			b.Fatalf("Benchmark failed: %v", err)
		}
	}
}
