package gateway

import (
	"testing"
	"time"

	"github.com/naren-m/panchangam/cache"
	"github.com/stretchr/testify/assert"
)

func TestWriteCacheHealthResponseReturnsWriteError(t *testing.T) {
	err := writeCacheHealthResponse(errorResponseWriter{}, time.Unix(0, 0).UTC())

	if err == nil {
		t.Fatal("expected write error")
	}
	assert.Contains(t, err.Error(), "write failed")
}

func TestConvertCacheToResponsePreservesEvents(t *testing.T) {
	response := convertCacheToResponse(&cache.PanchangamCacheData{
		Date:        "2024-01-15",
		Tithi:       "Purnima",
		Nakshatra:   "Hasta",
		Yoga:        "Siddhi",
		Karana:      "Vishti",
		SunriseTime: "06:45",
		SunsetTime:  "18:10",
		Events: []cache.Event{
			{Name: "Rahu Kalam", Time: "07:30", EventType: "RAHU_KALAM"},
		},
		Muhurtas: []cache.Muhurta{
			{Number: 16, Name: "Girisha", IsNight: true, Start: "2024-01-15T18:10:00+05:30", End: "2024-01-15T19:00:00+05:30"},
		},
		LimbIntervals: []cache.LimbInterval{
			{Kind: "TITHI", Number: 15, Name: "Purnima", Start: "2024-01-14T09:09:00+05:30", End: "2024-01-15T09:48:00+05:30"},
		},
	})

	responseMap, ok := response.(map[string]interface{})
	if !ok {
		t.Fatalf("expected response map, got %T", response)
	}
	if got := responseMap["date"]; got != "2024-01-15" {
		t.Fatalf("expected date to be preserved, got %v", got)
	}

	events, ok := responseMap["events"].([]map[string]interface{})
	if !ok {
		t.Fatalf("expected events list, got %T", responseMap["events"])
	}
	if len(events) != 1 {
		t.Fatalf("expected 1 event, got %d", len(events))
	}
	if got := events[0]["name"]; got != "Rahu Kalam" {
		t.Fatalf("expected event name to be preserved, got %v", got)
	}
	if got := events[0]["time"]; got != "07:30" {
		t.Fatalf("expected event time to be preserved, got %v", got)
	}
	if got := events[0]["event_type"]; got != "RAHU_KALAM" {
		t.Fatalf("expected event type to be preserved, got %v", got)
	}

	intervals, ok := responseMap["limb_intervals"].([]map[string]interface{})
	if !ok || len(intervals) != 1 {
		t.Fatalf("expected 1 limb interval, got %v", responseMap["limb_intervals"])
	}
	if got := intervals[0]["start"]; got != "2024-01-14T09:09:00+05:30" {
		t.Fatalf("expected interval start to be preserved, got %v", got)
	}
	if got := intervals[0]["number"]; got != int32(15) {
		t.Fatalf("expected interval number to be preserved, got %v", got)
	}

	muhurtas, ok := responseMap["muhurtas"].([]map[string]interface{})
	if !ok || len(muhurtas) != 1 {
		t.Fatalf("expected 1 muhurta, got %v", responseMap["muhurtas"])
	}
	if muhurtas[0]["name"] != "Girisha" || muhurtas[0]["is_night"] != true || muhurtas[0]["number"] != int32(16) {
		t.Fatalf("expected muhurta to be preserved, got %v", muhurtas[0])
	}
}
