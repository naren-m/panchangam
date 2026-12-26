package astronomy

import (
	"context"
	"testing"
	"time"
)

// 2026 Amanta months from the Swiss Ephemeris table in #148 (Hyderabad, IST).
func TestLunarMonthAt(t *testing.T) {
	calc := NewLunarMonthCalculator(newTestEphemerisManager())
	ctx := context.Background()

	cases := []struct {
		start    string // new moon that starts the month, IST
		name     string
		isAdhika bool
	}{
		{"2026-01-19 01:22", "Magha", false},
		{"2026-02-17 17:31", "Phalguna", false},
		{"2026-03-19 06:53", "Chaitra", false},
		{"2026-04-17 17:21", "Vaishakha", false},
		{"2026-05-17 01:31", "Jyeshtha", true},
		{"2026-06-15 08:24", "Jyeshtha", false},
		{"2026-07-14 15:13", "Ashadha", false},
		{"2026-08-12 23:06", "Shravana", false},
		{"2026-09-11 08:57", "Bhadrapada", false},
		{"2026-10-10 21:20", "Ashwin", false},
		{"2026-11-09 12:32", "Kartik", false},
		{"2026-12-09 06:21", "Margashirsha", false},
	}

	for _, c := range cases {
		t.Run(c.start, func(t *testing.T) {
			start := hyderabadTime(t, c.start)
			// Ten days in is well inside the month and Shukla paksha.
			m, err := calc.LunarMonthAt(ctx, start.Add(10*24*time.Hour))
			if err != nil {
				t.Fatal(err)
			}
			if m.Name != c.name || m.IsAdhika != c.isAdhika {
				t.Errorf("got %s adhika=%v, want %s adhika=%v", m.Name, m.IsAdhika, c.name, c.isAdhika)
			}
			if d := m.NewMoon.Sub(start); d < -30*time.Minute || d > 30*time.Minute {
				t.Errorf("new moon %s is %s from table %s", m.NewMoon, d, start)
			}
			if m.Paksha != "Shukla" {
				t.Errorf("paksha = %s, want Shukla", m.Paksha)
			}
			late, err := calc.LunarMonthAt(ctx, start.Add(22*24*time.Hour))
			if err != nil {
				t.Fatal(err)
			}
			if late.Paksha != "Krishna" || late.Name != c.name {
				t.Errorf("late month = %s %s, want Krishna %s", late.Paksha, late.Name, c.name)
			}
		})
	}
}
