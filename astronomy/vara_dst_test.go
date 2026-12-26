package astronomy

import (
	"context"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// Dates around daylight-saving changes. The clock-back days are 25 hours long
// and used to give a zero hora duration (issue #145).
func TestGetVaraForDateAroundDSTChanges(t *testing.T) {
	sanJose := Location{Latitude: 37.3382, Longitude: -121.8863}
	newYork := Location{Latitude: 40.7128, Longitude: -74.006}
	london := Location{Latitude: 51.5074, Longitude: -0.1278}

	tests := []struct {
		name string
		tz   string
		loc  Location
		date string
	}{
		{"San Jose back 2026", "America/Los_Angeles", sanJose, "2026-11-01"},
		{"San Jose back 2027", "America/Los_Angeles", sanJose, "2027-11-07"},
		{"New York back 2026", "America/New_York", newYork, "2026-11-01"},
		{"New York back 2027", "America/New_York", newYork, "2027-11-07"},
		{"London back 2026", "Europe/London", london, "2026-10-25"},
		{"London back 2027", "Europe/London", london, "2027-10-31"},
		{"San Jose forward 2026", "America/Los_Angeles", sanJose, "2026-03-08"},
		{"New York forward 2026", "America/New_York", newYork, "2026-03-08"},
		{"London forward 2026", "Europe/London", london, "2026-03-29"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			zone, err := time.LoadLocation(tt.tz)
			require.NoError(t, err)
			d, err := time.ParseInLocation("2006-01-02", tt.date, zone)
			require.NoError(t, err)

			vara, err := NewVaraCalculator().GetVaraForDate(context.Background(), d, tt.loc)
			require.NoError(t, err)
			require.NotNil(t, vara)
			assert.Equal(t, int(d.Weekday())+1, vara.Number)
			assert.GreaterOrEqual(t, vara.CurrentHora, 1)
			assert.LessOrEqual(t, vara.CurrentHora, 24)
			if tt.date == "2026-11-01" {
				assert.Equal(t, "Ravivara", vara.Name)
			}
		})
	}
}

func TestCalculateCurrentHoraNonPositiveDuration(t *testing.T) {
	sunrise := time.Date(2026, 11, 1, 7, 0, 0, 0, time.UTC)
	tests := []struct {
		name string
		next time.Time
	}{
		{"zero duration", sunrise},
		{"negative duration", sunrise.Add(-time.Hour)},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			vc := NewVaraCalculator()
			assert.NotPanics(t, func() {
				hora, planet := vc.calculateCurrentHora(context.Background(), sunrise, tt.next, sunrise.Add(time.Hour), 1)
				assert.Equal(t, 1, hora)
				assert.Equal(t, VaraData[1].PlanetaryLord, planet)
			})
		})
	}
}
