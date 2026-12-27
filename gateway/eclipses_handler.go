package gateway

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"
	"time"

	"github.com/naren-m/panchangam/astronomy"
)

const (
	defaultEclipseCount = 8
	maxEclipseCount     = 20
	// The years the eclipse times are offered for.
	minEclipseYear = 1900
	maxEclipseYear = 2100
)

type eclipseEntry struct {
	astronomy.Eclipse
	// BestPlace is absent when no listed city sees the eclipse.
	BestPlace *astronomy.EclipseCity `json:"best_place,omitempty"`
	// Local is present when lat and lng are given.
	Local *astronomy.LocalEclipse `json:"local,omitempty"`
}

type eclipsesResponse struct {
	After    time.Time      `json:"after"`
	Eclipses []eclipseEntry `json:"eclipses"`
}

// handleEclipses lists the next eclipses after a time (after, as YYYY-MM-DD or
// RFC 3339, default now; count, 1 to 20, default 8). With lat and lng each one
// also says what that place sees. All times are UTC.
func (g *GatewayServer) handleEclipses() http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}

		query := r.URL.Query()
		invalid := func(name, message string) {
			writeErrorResponse(w, r, http.StatusBadRequest, "INVALID_PARAMETER", message,
				map[string]interface{}{"parameter": name, "value": queryValue(query, name)})
		}

		after := time.Now().UTC()
		if raw := queryValue(query, "after"); raw != "" {
			parsed, err := time.Parse(time.RFC3339, raw)
			if err != nil {
				parsed, err = time.Parse("2006-01-02", raw)
			}
			if err != nil || parsed.Year() < minEclipseYear || parsed.Year() > maxEclipseYear {
				invalid("after", fmt.Sprintf("Invalid after. Expected YYYY-MM-DD or RFC 3339, from %d to %d",
					minEclipseYear, maxEclipseYear))
				return
			}
			after = parsed.UTC()
		}

		count := defaultEclipseCount
		if raw := queryValue(query, "count"); raw != "" {
			n, err := strconv.Atoi(raw)
			if err != nil || n < 1 || n > maxEclipseCount {
				invalid("count", fmt.Sprintf("Invalid count. Must be a whole number between 1 and %d", maxEclipseCount))
				return
			}
			count = n
		}

		var place *astronomy.GeoPoint
		lat, _, hasLat, latErr := parseQueryFloat(query, "lat")
		lng, _, hasLng, lngErr := parseQueryFloat(query, "lng")
		if hasLat || hasLng {
			// The negated ranges also refuse NaN.
			if !hasLat || latErr != nil || !(lat >= -90 && lat <= 90) {
				invalid("lat", "Invalid latitude. Must be between -90 and 90")
				return
			}
			if !hasLng || lngErr != nil || !(lng >= -180 && lng <= 180) {
				invalid("lng", "Invalid longitude. Must be between -180 and 180")
				return
			}
			place = &astronomy.GeoPoint{Latitude: lat, Longitude: lng}
		}

		started := time.Now()
		response := eclipsesResponse{After: after, Eclipses: []eclipseEntry{}}
		for _, eclipse := range astronomy.NextEclipses(after, count) {
			entry := eclipseEntry{Eclipse: eclipse, BestPlace: eclipse.BestPlace()}
			if place != nil {
				local := eclipse.Local(*place)
				entry.Local = &local
			}
			response.Eclipses = append(response.Eclipses, entry)
		}

		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "public, max-age=300")
		if err := json.NewEncoder(w).Encode(response); err != nil {
			logger.Error("Failed to encode eclipses response", "error", err)
			return
		}
		logger.Debug("Eclipses request completed", "after", after, "count", len(response.Eclipses),
			"with_place", place != nil, "duration", time.Since(started))
	}
}

// EclipsesHandler returns the /api/v1/eclipses handler, so it can be served without binding a port.
func (g *GatewayServer) EclipsesHandler() http.HandlerFunc {
	return g.handleEclipses()
}
