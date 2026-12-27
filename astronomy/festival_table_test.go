package astronomy

import (
	"context"
	"slices"
	"strings"
	"testing"
	"time"
)

var festivalPlaces = []struct {
	name, zone string
	location   Location
}{
	{"Hyderabad", "Asia/Kolkata", hyderabad},
	{"Milpitas", "America/Los_Angeles", Location{Latitude: 37.4323, Longitude: -121.8996}},
}

func festivalNames(t *testing.T, fc *FestivalCalendar, tc *TithiCalculator, day time.Time, location Location) []string {
	t.Helper()
	ctx := context.Background()
	sun, err := CalculateSunTimesWithContext(ctx, location, day)
	if err != nil {
		t.Fatal(err)
	}
	tithi, err := tc.GetTithiForTimeWithCalendarSystem(ctx, sun.Sunrise, "Purnimanta")
	if err != nil {
		t.Fatal(err)
	}
	names, err := festivalNamesOn(ctx, fc, day, location, tithi.Number)
	if err != nil {
		t.Fatal(err)
	}
	return names
}

func festivalNamesOn(ctx context.Context, fc *FestivalCalendar, day time.Time, location Location, tithi int) ([]string, error) {
	festivals, err := fc.GetFestivalsForDate(ctx, day, location, tithi)
	var names []string
	for _, f := range festivals {
		names = append(names, f.Name)
	}
	return names, err
}

// The dates of issue #198, as month-day: Hyderabad 2026, 2027, Milpitas 2026, 2027.
func TestFestivalDates(t *testing.T) {
	cases := []struct {
		name  string
		dates [2][2]string
	}{
		{"Makara Sankranti", [2][2]string{{"01-14", "01-15"}, {"01-14", "01-14"}}},
		{"Vasant Panchami", [2][2]string{{"01-23", "02-11"}, {"01-23", "02-11"}}},
		{"Maha Shivaratri", [2][2]string{{"02-15", "03-06"}, {"02-15", "03-05"}}},
		{"Holi", [2][2]string{{"03-03", "03-22"}, {"03-03", "03-22"}}},
		{"Ugadi", [2][2]string{{"03-19", "04-07"}, {"03-19", "04-07"}}},
		{"Rama Navami", [2][2]string{{"03-26", "04-15"}, {"03-26", "04-14"}}},
		{"Akshaya Tritiya", [2][2]string{{"04-20", "05-09"}, {"04-19", "05-08"}}},
		{"Guru Purnima", [2][2]string{{"07-29", "07-18"}, {"07-28", "07-18"}}},
		{"Raksha Bandhan", [2][2]string{{"08-28", "08-17"}, {"08-27", "08-16"}}},
		{"Krishna Janmashtami", [2][2]string{{"09-04", "08-25"}, {"09-04", "08-25"}}},
		{"Ganesh Chaturthi", [2][2]string{{"09-14", "09-04"}, {"09-14", "09-03"}}},
		{"Navaratri begins", [2][2]string{{"10-11", "09-30"}, {"10-11", "09-30"}}},
		{"Dussehra", [2][2]string{{"10-20", "10-09"}, {"10-20", "10-09"}}},
		{"Diwali", [2][2]string{{"11-08", "10-29"}, {"11-08", "10-28"}}},
		// Hyderabad 2026 only (issue #31), from Drik Panchang.
		{"Hanuman Jayanti", [2][2]string{{"04-02"}}},
		{"Durga Ashtami", [2][2]string{{"10-19"}}},
		{"Dhanteras", [2][2]string{{"11-06"}}},
		{"Govardhan Puja", [2][2]string{{"11-10"}}},
		{"Bhai Dooj", [2][2]string{{"11-11"}}},
		// Magha Purnima begins and ends between two sunrises.
		{"Magha Purnima", [2][2]string{{"02-01", "02-20"}, {"", ""}}},
	}

	fc := NewFestivalCalendarWithEphemeris(newTestEphemerisManager())
	tc := NewTithiCalculator(newTestEphemerisManager())
	for p, place := range festivalPlaces {
		zone, err := time.LoadLocation(place.zone)
		if err != nil {
			t.Fatal(err)
		}
		for y, year := range []int{2026, 2027} {
			got := map[string][]string{}
			for day := time.Date(year, 1, 1, 0, 0, 0, 0, zone); day.Year() == year; day = day.AddDate(0, 0, 1) {
				for _, name := range festivalNames(t, fc, tc, day, place.location) {
					got[name] = append(got[name], day.Format("01-02"))
					month, _, _ := strings.Cut(name, " ")
					if strings.Count(name, month) > 1 {
						t.Errorf("%s repeats its month", name)
					}
				}
			}
			for _, c := range cases {
				want := c.dates[p][y]
				if want == "" {
					continue
				}
				// Plain names repeat in other years' months only, so one date each.
				if !slices.Equal(got[c.name], []string{want}) {
					t.Errorf("%s %d %s: got %v, want %s", place.name, year, c.name, got[c.name], want)
				}
			}
		}
	}
}

// Each festival, solstice and equinox shows once a year, and every lunar month has
// one Ekadashi, one Purnima, one more Ekadashi and one Amavasya, in that order.
func TestFestivalsOncePerYear(t *testing.T) {
	once := []string{"Makara Sankranti", "Diwali", "Spring Equinox", "Summer Solstice", "Autumn Equinox", "Winter Solstice"}
	for _, rule := range festivalTable {
		once = append(once, rule.name)
	}
	cycle := []string{"Ekadashi", "Purnima", "Ekadashi", "Amavasya"}

	fc := NewFestivalCalendarWithEphemeris(newTestEphemerisManager())
	tc := NewTithiCalculator(newTestEphemerisManager())
	for _, place := range festivalPlaces {
		t.Run(place.name, func(t *testing.T) {
			zone, err := time.LoadLocation(place.zone)
			if err != nil {
				t.Fatal(err)
			}
			count := map[int]map[string]int{}
			next := -1 // position in cycle of the next plain day
			for day := time.Date(2024, 1, 1, 0, 0, 0, 0, zone); day.Year() <= 2030; day = day.AddDate(0, 0, 1) {
				if count[day.Year()] == nil {
					count[day.Year()] = map[string]int{}
				}
				for _, name := range festivalNames(t, fc, tc, day, place.location) {
					count[day.Year()][name]++
					kind := name[strings.LastIndex(name, " ")+1:]
					if !slices.Contains(cycle, kind) || name == "Guru Purnima" {
						continue
					}
					if next < 0 && kind == "Amavasya" {
						next = 0
						continue
					}
					if next < 0 {
						continue
					}
					if kind != cycle[next] {
						t.Fatalf("%s: got %s, want %s", day.Format("2006-01-02"), name, cycle[next])
					}
					next = (next + 1) % len(cycle)
				}
			}
			for year := 2024; year <= 2030; year++ {
				for _, name := range once {
					if count[year][name] != 1 {
						t.Errorf("%d %s shown %d times, want 1", year, name, count[year][name])
					}
				}
			}
		})
	}
}
