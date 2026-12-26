package astronomy

import (
	"context"
	"testing"
	"time"
)

func TestFindIndianBirthdays(t *testing.T) {
	ist, _ := time.LoadLocation("Asia/Kolkata")
	la, _ := time.LoadLocation("America/Los_Angeles")
	hyd := Location{Latitude: 17.385, Longitude: 78.4867}
	sf := Location{Latitude: 37.7749, Longitude: -122.4194}
	calc := NewBirthdayCalculator(newTestEphemerisManager())

	cases := []struct {
		name         string
		birth        string // YYYY-MM-DD
		clock        time.Duration
		timeKnown    bool
		residence    Location
		residenceTZ  *time.Location
		from         string
		years        int
		wantTithi    int
		wantMonth    string
		wantAdhika   bool
		wantNakshatr int
		wantDates    []string
		wantRule     string // rule of first date; empty = skip
		wantMonthRul string // month rule of first date; empty = skip
		wantWarnings []string
	}{
		{
			name: "Hyderabad residence", birth: "2016-08-20", clock: 10*time.Hour + 30*time.Minute, timeKnown: true,
			residence: hyd, residenceTZ: ist, from: "2027-01-01", years: 5,
			wantTithi: 17, wantMonth: "Shravana", wantNakshatr: 25,
			wantDates:    []string{"2027-08-19", "2028-08-07", "2029-08-26", "2030-08-15", "2031-08-04"},
			wantRule:     BirthdayRuleTithiAtSunrise,
			wantMonthRul: BirthdayMonthRuleNija,
		},
		{
			name: "San Francisco residence", birth: "2016-08-20", clock: 10*time.Hour + 30*time.Minute, timeKnown: true,
			residence: sf, residenceTZ: la, from: "2027-01-01", years: 5,
			wantTithi: 17, wantMonth: "Shravana", wantNakshatr: 25,
			wantDates: []string{"2027-08-18", "2028-08-06", "2029-08-25", "2030-08-14", "2031-08-04"},
		},
		{
			name: "skipped tithi uses the day it starts and ends", birth: "2023-01-03", clock: 10 * time.Hour, timeKnown: true,
			residence: hyd, residenceTZ: ist, from: "2027-01-01", years: 1,
			wantTithi: 12, wantMonth: "Pausha", wantNakshatr: 0,
			wantDates: []string{"2027-01-19"}, wantRule: BirthdayRuleTithiSkippedDayOfTithi,
		},
		{
			name: "tithi at two sunrises uses the first day", birth: "2023-01-17", clock: 10 * time.Hour, timeKnown: true,
			residence: hyd, residenceTZ: ist, from: "2027-01-01", years: 1,
			wantTithi: 25, wantMonth: "Pausha",
			wantDates: []string{"2027-01-31"}, wantRule: BirthdayRuleTithiAtTwoSunrisesFirst,
		},
		{
			name: "year with an adhika month uses the nija month", birth: "2016-08-20", clock: 10*time.Hour + 30*time.Minute, timeKnown: true,
			residence: hyd, residenceTZ: ist, from: "2042-01-01", years: 1,
			wantTithi: 17, wantMonth: "Shravana",
			wantDates: []string{"2042-09-01"}, wantMonthRul: BirthdayMonthRuleNijaAdhikaPresent,
		},
		{
			name: "birth in an adhika month uses the nija month of the same name", birth: "2023-07-18", clock: 10 * time.Hour, timeKnown: true,
			residence: hyd, residenceTZ: ist, from: "2027-01-01", years: 1,
			wantTithi: 1, wantMonth: "Shravana", wantAdhika: true,
			wantDates: []string{"2027-08-03"}, wantMonthRul: BirthdayMonthRuleNijaOfAdhikaBirth,
		},
		{
			name: "unknown birth time warns", birth: "2016-08-20", timeKnown: false,
			residence: hyd, residenceTZ: ist, from: "2027-01-01", years: 1,
			wantTithi: 17, wantMonth: "Shravana",
			wantWarnings: []string{BirthdayWarningTimeUnknown},
		},
	}

	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			bd, _ := time.Parse("2006-01-02", c.birth)
			from, _ := time.Parse("2006-01-02", c.from)
			res, err := calc.FindIndianBirthdays(context.Background(), BirthdayRequest{
				BirthDate: bd, BirthClock: c.clock, TimeKnown: c.timeKnown, BirthTZ: ist, BirthPlace: hyd,
				Residence: c.residence, ResidenceTZ: c.residenceTZ, From: from, Years: c.years,
			})
			if err != nil {
				t.Fatal(err)
			}
			if res.Birth.TithiNumber != c.wantTithi || res.Birth.LunarMonth != c.wantMonth || res.Birth.IsAdhikaMonth != c.wantAdhika {
				t.Errorf("birth = tithi %d %s adhika=%v, want %d %s adhika=%v", res.Birth.TithiNumber, res.Birth.LunarMonth,
					res.Birth.IsAdhikaMonth, c.wantTithi, c.wantMonth, c.wantAdhika)
			}
			if c.wantNakshatr != 0 && res.Birth.NakshatraNo != c.wantNakshatr {
				t.Errorf("nakshatra = %d, want %d", res.Birth.NakshatraNo, c.wantNakshatr)
			}
			if c.wantDates != nil {
				var got []string
				for _, d := range res.Dates {
					got = append(got, d.Date)
				}
				if len(got) != len(c.wantDates) {
					t.Fatalf("dates = %v, want %v", got, c.wantDates)
				}
				for i := range got {
					if got[i] != c.wantDates[i] {
						t.Errorf("dates = %v, want %v", got, c.wantDates)
						break
					}
				}
				if c.wantRule != "" && res.Dates[0].Rule != c.wantRule {
					t.Errorf("rule = %s, want %s", res.Dates[0].Rule, c.wantRule)
				}
				if c.wantMonthRul != "" && res.Dates[0].MonthRule != c.wantMonthRul {
					t.Errorf("month rule = %s, want %s", res.Dates[0].MonthRule, c.wantMonthRul)
				}
			}
			if len(res.Warnings) != len(c.wantWarnings) {
				t.Fatalf("warnings = %v, want %v", res.Warnings, c.wantWarnings)
			}
			for i, w := range c.wantWarnings {
				if res.Warnings[i] != w {
					t.Errorf("warning = %s, want %s", res.Warnings[i], w)
				}
			}
		})
	}
}

func TestFindIndianBirthdaysRejectsBadYears(t *testing.T) {
	calc := NewBirthdayCalculator(newTestEphemerisManager())
	for _, years := range []int{0, MaxBirthdayYears + 1} {
		_, err := calc.FindIndianBirthdays(context.Background(), BirthdayRequest{Years: years, BirthTZ: time.UTC, ResidenceTZ: time.UTC})
		if err == nil {
			t.Errorf("years=%d: want error", years)
		}
	}
}

func TestBirthInstantUsesWallClockOnDSTChangeDay(t *testing.T) {
	ny, err := time.LoadLocation("America/New_York")
	if err != nil {
		t.Skip("tzdata unavailable")
	}
	cases := []struct {
		name  string
		date  string
		clock time.Duration
		want  string
	}{
		{"spring-forward day", "2016-03-13", 10*time.Hour + 30*time.Minute, "2016-03-13 10:30 EDT"},
		{"fall-back day", "2016-11-06", 10*time.Hour + 30*time.Minute, "2016-11-06 10:30 EST"},
		{"ordinary day", "2016-08-20", 10*time.Hour + 30*time.Minute, "2016-08-20 10:30 EDT"},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			d, _ := time.Parse("2006-01-02", c.date)
			if got := birthInstant(d, c.clock, ny).Format("2006-01-02 15:04 MST"); got != c.want {
				t.Errorf("birthInstant = %s, want %s", got, c.want)
			}
		})
	}
}
