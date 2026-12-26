package astronomy

import (
	"context"
	"fmt"
	"testing"
	"time"
)

type refInterval struct {
	kind       LimbKind
	number     int
	start, end string // local time, "2006-01-02 15:04"
}

// dayIntervals returns every limb interval from sunrise on day to the next sunrise.
func dayIntervals(t *testing.T, loc Location, zone *time.Location, day time.Time) ([]LimbInterval, time.Time, time.Time) {
	t.Helper()
	ctx := context.Background()
	sun, err := CalculateSunTimesWithContext(ctx, loc, day)
	if err != nil {
		t.Fatal(err)
	}
	next, err := CalculateSunTimesWithContext(ctx, loc, day.AddDate(0, 0, 1))
	if err != nil {
		t.Fatal(err)
	}
	intervals, err := CalculateLimbIntervals(ctx, newTestEphemerisManager(), sun.Sunrise, next.Sunrise)
	if err != nil {
		t.Fatal(err)
	}
	return intervals, sun.Sunrise, next.Sunrise
}

// Reference: PyEphem, Lahiri, local time (issue #155).
func TestLimbIntervalsMatchReference(t *testing.T) {
	hyd := Location{Latitude: 17.385, Longitude: 78.4867}
	sf := Location{Latitude: 37.7749, Longitude: -122.4194}

	cases := []struct {
		name string
		loc  Location
		zone string
		day  string
		want []refInterval
	}{
		{"Hyderabad 2026-08-28", hyd, "Asia/Kolkata", "2026-08-28", []refInterval{
			{LimbTithi, 15, "2026-08-27 09:09", "2026-08-28 09:48"},
			{LimbTithi, 16, "2026-08-28 09:48", "2026-08-29 09:57"},
			{LimbNakshatra, 24, "2026-08-28 02:14", "2026-08-29 03:12"},
			{LimbNakshatra, 25, "2026-08-29 03:12", "2026-08-30 03:41"},
			{LimbYoga, 6, "2026-08-27 07:54", "2026-08-28 07:26"},
			{LimbYoga, 7, "2026-08-28 07:26", "2026-08-29 06:34"},
			{LimbKarana, 30, "2026-08-27 21:32", "2026-08-28 09:48"},
			{LimbKarana, 31, "2026-08-28 09:48", "2026-08-28 21:56"},
			{LimbKarana, 32, "2026-08-28 21:56", "2026-08-29 09:57"},
		}},
		{"San Francisco 2026-12-25", sf, "America/Los_Angeles", "2026-12-25", []refInterval{
			{LimbTithi, 17, "2026-12-24 13:37", "2026-12-25 09:56"},
			{LimbTithi, 18, "2026-12-25 09:56", "2026-12-26 06:35"},
			{LimbTithi, 19, "2026-12-26 06:35", "2026-12-27 03:43"},
			{LimbNakshatra, 7, "2026-12-24 12:16", "2026-12-25 09:19"},
			{LimbNakshatra, 8, "2026-12-25 09:19", "2026-12-26 06:42"},
			{LimbNakshatra, 9, "2026-12-26 06:42", "2026-12-27 04:34"},
			{LimbYoga, 26, "2026-12-24 18:57", "2026-12-25 14:45"},
			{LimbYoga, 27, "2026-12-25 14:45", "2026-12-26 10:51"},
			{LimbKarana, 34, "2026-12-24 23:45", "2026-12-25 09:56"},
			{LimbKarana, 35, "2026-12-25 09:56", "2026-12-25 20:12"},
			{LimbKarana, 36, "2026-12-25 20:12", "2026-12-26 06:35"},
			{LimbKarana, 37, "2026-12-26 06:35", "2026-12-26 17:05"},
		}},
		{"Hyderabad 2026-03-19, tithi 1 at no sunrise", hyd, "Asia/Kolkata", "2026-03-19", []refInterval{
			{LimbTithi, 30, "2026-03-18 08:25", "2026-03-19 06:53"},
			{LimbTithi, 1, "2026-03-19 06:53", "2026-03-20 04:52"},
			{LimbTithi, 2, "2026-03-20 04:52", "2026-03-21 02:31"},
			{LimbNakshatra, 26, "2026-03-19 05:20", "2026-03-20 04:04"},
			{LimbNakshatra, 27, "2026-03-20 04:04", "2026-03-21 02:27"},
			{LimbYoga, 24, "2026-03-19 04:00", "2026-03-20 01:15"},
			{LimbYoga, 25, "2026-03-20 01:15", "2026-03-20 22:13"},
			{LimbKarana, 60, "2026-03-18 19:43", "2026-03-19 06:53"},
			{LimbKarana, 1, "2026-03-19 06:53", "2026-03-19 17:56"},
			{LimbKarana, 2, "2026-03-19 17:56", "2026-03-20 04:52"},
			{LimbKarana, 3, "2026-03-20 04:52", "2026-03-20 15:44"},
		}},
	}

	const tolerance = 3 * time.Minute
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			zone, err := time.LoadLocation(c.zone)
			if err != nil {
				t.Fatal(err)
			}
			day, err := time.ParseInLocation("2006-01-02", c.day, zone)
			if err != nil {
				t.Fatal(err)
			}
			got, _, _ := dayIntervals(t, c.loc, zone, day)
			if len(got) != len(c.want) {
				t.Fatalf("got %d intervals, want %d: %v", len(got), len(c.want), got)
			}
			for i, want := range c.want {
				start, _ := time.ParseInLocation("2006-01-02 15:04", want.start, zone)
				end, _ := time.ParseInLocation("2006-01-02 15:04", want.end, zone)
				g := got[i]
				label := fmt.Sprintf("%s #%d", want.kind, want.number)
				if g.Kind != want.kind || g.Number != want.number {
					t.Errorf("row %d: got %s #%d, want %s", i, g.Kind, g.Number, label)
					continue
				}
				if g.Name == "" {
					t.Errorf("%s has no name", label)
				}
				if d := g.Start.Sub(start).Abs(); d > tolerance {
					t.Errorf("%s start %s, want %s (off by %s)", label, g.Start.In(zone).Format("01-02 15:04"), want.start, d)
				}
				if d := g.End.Sub(end).Abs(); d > tolerance {
					t.Errorf("%s end %s, want %s (off by %s)", label, g.End.In(zone).Format("01-02 15:04"), want.end, d)
				}
			}
		})
	}
}

// Every day of a month: for each kind the intervals run from sunrise to the
// next sunrise with no gap and no overlap, and each interval holds the value it
// claims.
func TestLimbIntervalsCoverEveryDayOfMonth(t *testing.T) {
	hyd := Location{Latitude: 17.385, Longitude: 78.4867}
	zone, err := time.LoadLocation("Asia/Kolkata")
	if err != nil {
		t.Fatal(err)
	}
	m := newTestEphemerisManager()
	ctx := context.Background()
	specs := map[LimbKind]limbSpec{LimbTithi: tithiSpec, LimbNakshatra: nakshatraSpec, LimbYoga: yogaSpec, LimbKarana: karanaSpec}

	mostPerDay := map[LimbKind]int{}
	for d := 1; d <= 31; d++ {
		day := time.Date(2026, time.August, d, 0, 0, 0, 0, zone)
		all, sunrise, nextSunrise := dayIntervals(t, hyd, zone, day)

		byKind := map[LimbKind][]LimbInterval{}
		for _, interval := range all {
			byKind[interval.Kind] = append(byKind[interval.Kind], interval)
		}
		for kind, spec := range specs {
			list := byKind[kind]
			if len(list) == 0 {
				t.Fatalf("%s: no %s intervals", day.Format("2006-01-02"), kind)
			}
			if len(list) > mostPerDay[kind] {
				mostPerDay[kind] = len(list)
			}
			if list[0].Start.After(sunrise) || !list[0].End.After(sunrise) {
				t.Errorf("%s %s: first interval %s-%s does not hold sunrise %s", day.Format("2006-01-02"), kind, list[0].Start, list[0].End, sunrise)
			}
			last := list[len(list)-1]
			if !last.Start.Before(nextSunrise) || last.End.Before(nextSunrise) {
				t.Errorf("%s %s: last interval %s-%s does not reach next sunrise %s", day.Format("2006-01-02"), kind, last.Start, last.End, nextSunrise)
			}
			for i, interval := range list {
				if !interval.End.After(interval.Start) {
					t.Errorf("%s %s #%d: end %s is not after start %s", day.Format("2006-01-02"), kind, interval.Number, interval.End, interval.Start)
				}
				if i > 0 && !interval.Start.Equal(list[i-1].End) {
					t.Errorf("%s %s: gap or overlap between #%d and #%d", day.Format("2006-01-02"), kind, list[i-1].Number, interval.Number)
				}
				mid := interval.Start.Add(interval.End.Sub(interval.Start) / 2)
				idx, err := spec.indexAt(ctx, m, mid)
				if err != nil {
					t.Fatal(err)
				}
				if idx+1 != interval.Number {
					t.Errorf("%s %s: at the middle of #%d the ephemeris says #%d", day.Format("2006-01-02"), kind, interval.Number, idx+1)
				}
			}
		}
	}
	if mostPerDay[LimbKarana] < 3 {
		t.Errorf("expected a day with 3 karanas, most was %d", mostPerDay[LimbKarana])
	}
	if mostPerDay[LimbTithi] < 2 && mostPerDay[LimbNakshatra] < 2 {
		t.Errorf("expected a day with 2 tithis or 2 nakshatras, got %v", mostPerDay)
	}
}
