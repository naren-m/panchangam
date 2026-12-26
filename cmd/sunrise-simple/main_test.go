package main

import (
	"bytes"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/naren-m/panchangam/astronomy"
)

func TestWriteSunriseSimpleError(t *testing.T) {
	var out bytes.Buffer

	if err := writeSunriseSimpleError(&out, errors.New("invalid date")); err != nil {
		t.Fatalf("writeSunriseSimpleError returned error: %v", err)
	}

	want := "invalid date\n"
	if got := out.String(); got != want {
		t.Fatalf("writeSunriseSimpleError() output = %q, want %q", got, want)
	}
}

func TestResolveSunriseSimpleLocationUsesPreset(t *testing.T) {
	name, lat, lon, err := resolveSunriseSimpleLocation(" tokyo ", 1, 2)
	if err != nil {
		t.Fatalf("resolveSunriseSimpleLocation returned error: %v", err)
	}
	if name != "Tokyo" {
		t.Fatalf("expected Tokyo preset name, got %q", name)
	}
	if lat != 35.6762 || lon != 139.6503 {
		t.Fatalf("expected Tokyo coordinates, got lat=%f lon=%f", lat, lon)
	}
}

func TestResolveSunriseSimpleLocationPreservesCustomCoordinates(t *testing.T) {
	name, lat, lon, err := resolveSunriseSimpleLocation("", 12.3, 45.6)
	if err != nil {
		t.Fatalf("resolveSunriseSimpleLocation returned error: %v", err)
	}
	if name != "" {
		t.Fatalf("expected no preset name, got %q", name)
	}
	if lat != 12.3 || lon != 45.6 {
		t.Fatalf("expected custom coordinates, got lat=%f lon=%f", lat, lon)
	}
}

func TestResolveSunriseSimpleLocationReportsAvailablePresets(t *testing.T) {
	_, _, _, err := resolveSunriseSimpleLocation("unknown", 1, 2)
	if err == nil {
		t.Fatal("expected unknown location to return an error")
	}
	if !strings.Contains(err.Error(), "Available: nyc, london, tokyo, sydney, mumbai, capetown") {
		t.Fatalf("expected available preset list in error, got %v", err)
	}
}

func TestParseSunriseSimpleDateTrimsInput(t *testing.T) {
	date, err := parseSunriseSimpleDate(" 2024-06-21 ", 0)
	if err != nil {
		t.Fatalf("parseSunriseSimpleDate returned error: %v", err)
	}
	if date.Year() != 2024 || date.Month() != time.June || date.Day() != 21 {
		t.Fatalf("expected 2024-06-21, got %s", date.Format(time.RFC3339))
	}

	// Default NYC location: west of UTC, the day must still be positive and on one local date.
	for _, c := range []struct {
		name     string
		lat, lon float64
	}{{"nyc", 40.7128, -74.0060}, {"sydney", -33.8688, 151.2093}, {"tokyo", 35.6762, 139.6503}} {
		d, err := parseSunriseSimpleDate("2026-06-21", c.lon)
		if err != nil {
			t.Fatal(err)
		}
		st, err := astronomy.CalculateSunTimes(astronomy.Location{Latitude: c.lat, Longitude: c.lon}, d)
		if err != nil {
			t.Fatal(err)
		}
		rise, set := st.Sunrise.In(d.Location()), st.Sunset.In(d.Location())
		if !set.After(rise) || rise.Format("2006-01-02") != "2026-06-21" || set.Format("2006-01-02") != "2026-06-21" {
			t.Fatalf("%s: sunrise %s, sunset %s should be on 2026-06-21 with a positive day", c.name, rise, set)
		}
	}
}
