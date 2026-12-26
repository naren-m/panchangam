package astronomy

import (
	"context"
	"testing"
	"time"
)

func TestInauspiciousPeriodsByWeekday(t *testing.T) {
	// 2024-01-07 is a Sunday. Day runs 06:00-18:00, so each part is 90 minutes.
	// Expected values are clock times "HH:MM" of the start of each period.
	rows := []struct {
		name             string
		day              int
		rahu, yama, guli string
	}{
		{"Sunday", 7, "16:30", "12:00", "15:00"},
		{"Monday", 8, "07:30", "10:30", "13:30"},
		{"Tuesday", 9, "15:00", "09:00", "12:00"},
		{"Wednesday", 10, "12:00", "07:30", "10:30"},
		{"Thursday", 11, "13:30", "06:00", "09:00"},
		{"Friday", 12, "10:30", "15:00", "07:30"},
		{"Saturday", 13, "09:00", "13:30", "06:00"},
	}
	for _, r := range rows {
		t.Run(r.name, func(t *testing.T) {
			date := time.Date(2024, 1, r.day, 0, 0, 0, 0, time.UTC)
			sunrise := date.Add(6 * time.Hour)
			sunset := date.Add(18 * time.Hour)
			ctx := context.Background()
			checks := []struct {
				label string
				p     *TimePeriod
				start string
			}{
				{"rahu", calculateRahuKalam(ctx, sunrise, sunset, date), r.rahu},
				{"yama", calculateYamagandam(ctx, sunrise, sunset, date), r.yama},
				{"gulika", calculateGulikaKalam(ctx, sunrise, sunset, date), r.guli},
			}
			for _, c := range checks {
				wantStart, _ := time.Parse("15:04", c.start)
				start := date.Add(time.Duration(wantStart.Hour())*time.Hour + time.Duration(wantStart.Minute())*time.Minute)
				if !c.p.Start.Equal(start) || !c.p.End.Equal(start.Add(90*time.Minute)) {
					t.Errorf("%s: got %s-%s, want start %s for 90m", c.label, c.p.Start.Format("15:04"), c.p.End.Format("15:04"), c.start)
				}
			}
		})
	}
}

func TestInauspiciousPeriodsHyderabadChristmas2026(t *testing.T) {
	ist, err := time.LoadLocation("Asia/Kolkata")
	if err != nil {
		t.Skipf("tzdata unavailable: %v", err)
	}
	loc := Location{Latitude: 17.385, Longitude: 78.4867}
	date := time.Date(2026, 12, 25, 0, 0, 0, 0, ist) // Friday
	p, err := CalculateTraditionalPeriods(loc, date)
	if err != nil {
		t.Fatal(err)
	}
	for _, c := range []struct {
		name string
		got  time.Time
		want string
	}{
		{"rahu", p.RahuKalam.Start, "10:52"},
		{"yama", p.Yamagandam.Start, "15:02"},
		{"gulika", p.GulikaKalam.Start, "08:06"},
	} {
		w, _ := time.Parse("15:04", c.want)
		want := time.Date(2026, 12, 25, w.Hour(), w.Minute(), 0, 0, ist)
		if d := c.got.In(ist).Sub(want); d < -2*time.Minute || d > 2*time.Minute {
			t.Errorf("%s: got %s IST, want %s ±2m", c.name, c.got.In(ist).Format("15:04"), c.want)
		}
	}
}
