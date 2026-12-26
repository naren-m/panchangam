package panchangam

import (
	"context"
	"strconv"
	"strings"
	"testing"
	"time"

	ppb "github.com/naren-m/panchangam/proto"
	"github.com/stretchr/testify/require"
)

func TestSanJoseJune42026MatchesReferencePanchangam(t *testing.T) {
	server := NewPanchangamServer()

	resp, err := server.Get(context.Background(), &ppb.GetPanchangamRequest{
		Date:              "2026-06-04",
		Latitude:          37.3382,
		Longitude:         -121.8863,
		Timezone:          "America/Los_Angeles",
		Region:            "California",
		CalculationMethod: "Drik",
		Locale:            "en",
	})
	require.NoError(t, err)
	require.NotNil(t, resp)
	require.NotNil(t, resp.PanchangamData)

	data := resp.PanchangamData

	require.Contains(t, data.Tithi, "Chathurthi")
	require.Contains(t, data.Nakshatra, "Uttara Ashadha")
	require.Contains(t, data.Yoga, "Brahma")
	require.Contains(t, data.Karana, "Balava")
	require.Equal(t, "Guruvara", panchangamEventValue(data.Events, "VARA", "Vara: "))
	require.Equal(t, "Makara", panchangamEventValue(data.Events, "RAASI", "Raasi: "))
	requirePanchangamClockBetween(t, data.Events, "TITHI_END", "10:45:00", "11:15:00")

	abhijitStart := panchangamEventTime(t, data.Events, "ABHIJIT_MUHURTA")
	require.False(t, abhijitStart.Before(panchangamClockTime(t, "12:00:00")), "Abhijit Muhurta should be near midday")
	require.False(t, abhijitStart.After(panchangamClockTime(t, "13:30:00")), "Abhijit Muhurta should be near midday")
}

func TestSanJoseJune42026CurrentTimeMatchesReferencePanchangam(t *testing.T) {
	server := NewPanchangamServer()

	resp, err := server.Get(context.Background(), &ppb.GetPanchangamRequest{
		Date:              "2026-06-04T15:28:04-07:00",
		Latitude:          37.3382,
		Longitude:         -121.8863,
		Timezone:          "America/Los_Angeles",
		Region:            "California",
		CalculationMethod: "Drik",
		Locale:            "en",
	})
	require.NoError(t, err)
	require.NotNil(t, resp)
	require.NotNil(t, resp.PanchangamData)

	data := resp.PanchangamData
	require.Equal(t, "2026-06-04", data.Date)
	require.Contains(t, data.Tithi, "Panchami")
	require.Contains(t, data.Nakshatra, "Shravana")
	require.Contains(t, data.Yoga, "Brahma")
	require.Contains(t, data.Karana, "Kaulava")
	require.Equal(t, "Guruvara", panchangamEventValue(data.Events, "VARA", "Vara: "))
	require.Equal(t, "Makara", panchangamEventValue(data.Events, "RAASI", "Raasi: "))
	requirePanchangamClockBetween(t, data.Events, "TITHI_START", "10:45:00", "11:15:00")
	requirePanchangamClockBetween(t, data.Events, "TITHI_END", "12:35:00", "13:05:00")
}

func panchangamEventValue(events []*ppb.PanchangamEvent, eventType, prefix string) string {
	for _, event := range events {
		if event != nil && event.EventType == eventType {
			return strings.TrimPrefix(event.Name, prefix)
		}
	}
	return ""
}

func panchangamEventTime(t *testing.T, events []*ppb.PanchangamEvent, eventType string) time.Time {
	t.Helper()

	for _, event := range events {
		if event == nil || event.EventType != eventType {
			continue
		}
		return panchangamClockTime(t, event.Time)
	}

	t.Fatalf("missing %s event", eventType)
	return time.Time{}
}

func requirePanchangamClockBetween(t *testing.T, events []*ppb.PanchangamEvent, eventType, minClock, maxClock string) {
	t.Helper()

	actual := panchangamEventTime(t, events, eventType)
	require.False(t, actual.Before(panchangamClockTime(t, minClock)), "%s should be after %s, got %s", eventType, minClock, actual.Format("15:04:05"))
	require.False(t, actual.After(panchangamClockTime(t, maxClock)), "%s should be before %s, got %s", eventType, maxClock, actual.Format("15:04:05"))
}

func panchangamClockTime(t *testing.T, value string) time.Time {
	t.Helper()

	parsed, err := time.Parse("15:04:05", value)
	require.NoError(t, err)
	return parsed
}

func TestHyderabadMoonEventsInResponse(t *testing.T) {
	server := NewPanchangamServer()
	get := func(date string) []*ppb.PanchangamEvent {
		resp, err := server.Get(context.Background(), &ppb.GetPanchangamRequest{
			Date:              date,
			Latitude:          17.385,
			Longitude:         78.4867,
			Timezone:          "Asia/Kolkata",
			Region:            "Telangana",
			CalculationMethod: "Drik",
			Locale:            "en",
		})
		require.NoError(t, err)
		require.NotNil(t, resp.PanchangamData)
		return resp.PanchangamData.Events
	}
	hasEvent := func(events []*ppb.PanchangamEvent, eventType string) bool {
		for _, e := range events {
			if e != nil && e.EventType == eventType {
				return true
			}
		}
		return false
	}

	t.Run("reference day", func(t *testing.T) {
		events := get("2026-12-25")
		requirePanchangamClockBetween(t, events, "MOONRISE", "19:15:00", "19:25:00")
		requirePanchangamClockBetween(t, events, "MOONSET", "07:49:00", "07:59:00")
	})

	t.Run("moon phase follows the positions", func(t *testing.T) {
		// Reference: PyEphem (issue #176).
		for date, want := range map[string]struct {
			name         string
			illumination float64
		}{
			"2026-07-01": {"Waning Gibbous", 99.0},
			"2026-12-24": {"Full Moon", 99.9},
			"2026-12-26": {"Waning Gibbous", 94.1},
		} {
			value := panchangamEventValue(get(date), "MOON_PHASE", "Moon Phase: ")
			head, tail, found := strings.Cut(value, " (")
			require.True(t, found, "%s: %q", date, value)
			illumination, err := strconv.ParseFloat(strings.TrimSuffix(tail, "% illuminated)"), 64)
			require.NoError(t, err)
			require.Equal(t, want.name, head, date)
			require.InDelta(t, want.illumination, illumination, 0.5, date)
		}
	})

	t.Run("festival lines", func(t *testing.T) {
		resp, err := server.Get(context.Background(), &ppb.GetPanchangamRequest{
			Date: "2027-03-22", Latitude: 37.4323, Longitude: -121.8996, Timezone: "America/Los_Angeles",
		})
		require.NoError(t, err)
		festivals := resp.PanchangamData.GetFestivals()
		require.Len(t, festivals, 1)
		require.Equal(t, "Holi", festivals[0].Name)
		require.Equal(t, "The spring festival of colors.", festivals[0].What)
		require.Equal(t, "It is the day after the evening when the Moon of Phalguna is full.", festivals[0].How)
	})

	t.Run("day without moonrise", func(t *testing.T) {
		// 2026-01-10 at Hyderabad has a moonset but no moonrise (found by scanning in
		// TestLunarTimesDayWithoutMoonrise).
		events := get("2026-01-10")
		require.False(t, hasEvent(events, "MOONRISE"), "no moonrise that day")
		require.True(t, hasEvent(events, "MOONSET"))
	})
}

func TestResponseCarriesLimbTimesAndIntervals(t *testing.T) {
	server := NewPanchangamServer()

	resp, err := server.Get(context.Background(), &ppb.GetPanchangamRequest{
		Date:      "2026-08-28",
		Latitude:  17.385,
		Longitude: 78.4867,
		Timezone:  "Asia/Kolkata",
		Region:    "India",
	})
	require.NoError(t, err)
	data := resp.PanchangamData

	// Reference (PyEphem, Lahiri): nakshatra 24 from 02:14, yoga 6 from 07:54
	// the day before, karana 30 from 21:32 the day before. Events carry clock time only.
	wantStart := map[string]string{"NAKSHATRA": "02:14:00", "YOGA": "07:54:00", "KARANA": "21:32:00"}
	for eventType, want := range wantStart {
		got := panchangamEventTime(t, data.Events, eventType)
		require.NotEqual(t, panchangamClockTime(t, "00:00:00"), got, "%s event must not use the 00:00:00 placeholder", eventType)
		require.WithinDuration(t, panchangamClockTime(t, want), got, 3*time.Minute, "%s start", eventType)
	}

	counts := map[string]int{}
	for _, interval := range data.LimbIntervals {
		counts[interval.Kind]++
		start, err := time.Parse(time.RFC3339, interval.Start)
		require.NoError(t, err)
		end, err := time.Parse(time.RFC3339, interval.End)
		require.NoError(t, err)
		require.True(t, end.After(start))
		require.True(t, strings.HasSuffix(interval.Start, "+05:30"), "start %s must carry the local offset", interval.Start)
		require.True(t, strings.HasSuffix(interval.End, "+05:30"), "end %s must carry the local offset", interval.End)
		require.NotEmpty(t, interval.Name)
	}
	require.Equal(t, map[string]int{"TITHI": 2, "NAKSHATRA": 2, "YOGA": 2, "KARANA": 3}, counts)

	// 30 muhurtas, 15 day then 15 night, with no gap, and the 8th is Abhijit.
	require.Len(t, data.Muhurtas, 30)
	for i, m := range data.Muhurtas {
		require.Equal(t, int32(i+1), m.Number)
		require.Equal(t, i >= 15, m.IsNight)
		require.True(t, strings.HasSuffix(m.Start, "+05:30"), "start %s must carry the local offset", m.Start)
		if i > 0 {
			require.Equal(t, data.Muhurtas[i-1].End, m.Start, "no gap before muhurta %d", i+1)
		}
	}
	abhijitStart, err := time.Parse(time.RFC3339, data.Muhurtas[7].Start)
	require.NoError(t, err)
	require.WithinDuration(t, panchangamClockTime(t, "11:52:00"), panchangamClockTime(t, abhijitStart.Format("15:04:05")), 3*time.Minute)
	require.Equal(t, panchangamEventTime(t, data.Events, "ABHIJIT_MUHURTA"), panchangamClockTime(t, abhijitStart.Format("15:04:05")))
}
