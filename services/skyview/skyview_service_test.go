package skyview

import (
	"context"
	"math"
	"testing"
	"time"

	"github.com/naren-m/panchangam/astronomy/ephemeris"
)

func TestSkyViewService_GetSkyView(t *testing.T) {
	mockProvider := &MockEphemerisProvider{
		planetary: createMockEphemerisData(),
		lunar:     createMockLunarPosition(),
		available: true,
	}

	service := NewSkyViewService(mockProvider)
	observer := Observer{
		Latitude:  40.7128,
		Longitude: -74.006,
		Altitude:  0,
		Timezone:  "America/New_York",
	}

	response, err := service.GetSkyView(
		context.Background(),
		observer,
		time.Date(2000, 1, 1, 12, 0, 0, 0, time.UTC),
	)

	if err != nil {
		t.Fatalf("GetSkyView() error = %v", err)
	}
	if response == nil {
		t.Fatal("GetSkyView() returned nil response")
	}
	if response.Observer.Latitude != observer.Latitude {
		t.Errorf("Observer.Latitude = %v, want %v", response.Observer.Latitude, observer.Latitude)
	}
	if len(response.Bodies) == 0 {
		t.Error("GetSkyView() returned no bodies")
	}

	expectedBodies := []string{"sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn"}
	bodyMap := make(map[string]bool)
	for _, body := range response.Bodies {
		bodyMap[body.ID] = true
	}

	for _, expected := range expectedBodies {
		if !bodyMap[expected] {
			t.Errorf("Missing expected body: %s", expected)
		}
	}

	if len(response.VisibleBodies) > len(response.Bodies) {
		t.Error("More visible bodies than total bodies")
	}

	expectedJD := 2451545.0
	if math.Abs(response.JulianDay-expectedJD) > 0.1 {
		t.Errorf("JulianDay = %v, want %v ± 0.1", response.JulianDay, expectedJD)
	}

	if response.LocalSiderealTime < 0 || response.LocalSiderealTime >= 360 {
		t.Errorf("LocalSiderealTime = %v, want value in [0, 360)", response.LocalSiderealTime)
	}
}

func TestSkyViewService_GetSkyView_NilProvider(t *testing.T) {
	service := NewSkyViewService(nil)
	observer := Observer{
		Latitude:  0,
		Longitude: 0,
		Altitude:  0,
		Timezone:  "UTC",
	}

	_, err := service.GetSkyView(context.Background(), observer, time.Now())

	if err == nil {
		t.Error("GetSkyView() with nil provider should return error")
	}
}

// angularSeparation returns the great-circle angle in degrees between two alt/az directions.
func angularSeparation(alt1, az1, alt2, az2 float64) float64 {
	a1, a2 := alt1*degToRad, alt2*degToRad
	dAz := (az1 - az2) * degToRad
	c := math.Sin(a1)*math.Sin(a2) + math.Cos(a1)*math.Cos(a2)*math.Cos(dAz)
	return math.Acos(math.Max(-1, math.Min(1, c))) * radToDeg
}

// TestSkyViewService_GetSkyView_AltAz checks horizontal coordinates against PyEphem (no refraction), issue #180.
func TestSkyViewService_GetSkyView_AltAz(t *testing.T) {
	type altAz struct{ alt, az float64 }
	places := map[string]Observer{
		"Hyderabad":     {Latitude: 17.385, Longitude: 78.4867},
		"San Francisco": {Latitude: 37.7749, Longitude: -122.4194},
		"Sydney":        {Latitude: -33.87, Longitude: 151.21},
	}
	june := time.Date(2026, 6, 1, 12, 0, 0, 0, time.UTC)
	dec := time.Date(2026, 12, 26, 20, 0, 0, 0, time.UTC)
	tests := []struct {
		place string
		when  time.Time
		want  map[string]altAz
	}{
		{"Hyderabad", june, map[string]altAz{"sun": {16.3, 288.6}, "moon": {-29.7, 112.9}, "venus": {51.3, 287.6}, "jupiter": {59.3, 283.4}}},
		{"Hyderabad", dec, map[string]altAz{"sun": {-71.8, 112.2}, "moon": {67.7, 87.0}, "venus": {-25.9, 97.6}, "jupiter": {55.7, 91.5}}},
		{"San Francisco", june, map[string]altAz{"sun": {-9.0, 52.8}, "moon": {11.0, 219.7}, "venus": {-25.1, 20.1}, "jupiter": {-29.6, 12.2}}},
		{"San Francisco", dec, map[string]altAz{"sun": {28.8, 177.3}, "moon": {-22.2, 314.7}, "venus": {22.5, 229.0}, "jupiter": {-16.5, 302.4}}},
		{"Sydney", june, map[string]altAz{"sun": {-62.5, 252.0}, "moon": {53.7, 92.0}, "venus": {-32.2, 279.5}, "jupiter": {-24.0, 280.9}}},
		{"Sydney", dec, map[string]altAz{"sun": {13.6, 109.2}, "moon": {19.4, 309.0}, "venus": {48.5, 71.6}, "jupiter": {30.8, 316.7}}},
	}

	service := NewSkyViewService(ephemeris.NewSwissProvider())
	for _, tt := range tests {
		t.Run(tt.place+" "+tt.when.Format("2006-01-02T15:04"), func(t *testing.T) {
			resp, err := service.GetSkyView(context.Background(), places[tt.place], tt.when)
			if err != nil {
				t.Fatalf("GetSkyView() error = %v", err)
			}
			for _, body := range resp.Bodies {
				want, ok := tt.want[body.ID]
				if !ok {
					continue
				}
				tol := 0.5
				if body.ID == "moon" {
					tol = 1.2 // table is for the Earth's surface; ours is geocentric
				}
				// The table is for the Earth's surface, as the topocentric direction is.
				if top := body.Topocentric; top != nil {
					if sep := angularSeparation(top.Altitude, top.Azimuth, want.alt, want.az); sep > 0.5 {
						t.Errorf("%s topocentric alt/az = %.1f/%.1f, want %.1f/%.1f (%.2f° apart)",
							body.ID, top.Altitude, top.Azimuth, want.alt, want.az, sep)
					}
				}
				h := body.HorizontalCoords
				if sep := angularSeparation(h.Altitude, h.Azimuth, want.alt, want.az); sep > tol {
					t.Errorf("%s alt/az = %.1f/%.1f, want %.1f/%.1f (%.2f° apart, tolerance %.1f°)",
						body.ID, h.Altitude, h.Azimuth, want.alt, want.az, sep, tol)
				}
			}
		})
	}
}
