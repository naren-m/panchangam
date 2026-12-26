package gateway

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/naren-m/panchangam/services/skyview"
)

// Limits for a multi-moment sky view request. 288 steps is a day at 5 minutes.
const (
	maxSkyViewSteps       = 288
	maxSkyViewStepMinutes = 1440
)

// skyViewSeries is the response when count and step_minutes are given.
type skyViewSeries struct {
	StepMinutes int                        `json:"step_minutes"`
	Snapshots   []*skyview.SkyViewResponse `json:"snapshots"`
}

// handleSkyView handles requests for sky visualization data. With count (1 to
// 288) and step_minutes (1 to 1440) it returns count snapshots that start at
// date and time; without them it returns the single moment.
func (g *GatewayServer) handleSkyView() http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}

		if g.ephemerisProvider == nil {
			writeErrorResponse(w, r, http.StatusServiceUnavailable, "EPHEMERIS_UNAVAILABLE",
				"Ephemeris data provider is not available", nil)
			return
		}

		query := r.URL.Query()

		dateStr := queryValue(query, "date")
		timeStr := queryValue(query, "time")
		observationTime, err := parseSkyViewObservationTime(dateStr, timeStr, time.Now().UTC())
		if err != nil {
			if timeStr != "" {
				writeErrorResponse(w, r, http.StatusBadRequest, "INVALID_DATETIME",
					"Invalid date/time format. Expected: date=YYYY-MM-DD&time=HH:MM:SS", map[string]interface{}{
						"date": dateStr,
						"time": timeStr,
					})
				return
			}
			writeErrorResponse(w, r, http.StatusBadRequest, "INVALID_DATE",
				"Invalid date format. Expected: YYYY-MM-DD", map[string]interface{}{
					"date": dateStr,
				})
			return
		}

		lat, latValue, ok, err := parseQueryFloat(query, "lat")
		if !ok {
			writeErrorResponse(w, r, http.StatusBadRequest, "MISSING_PARAMETER",
				"Missing required parameter: lat", nil)
			return
		}

		if err != nil || lat < -90 || lat > 90 {
			writeErrorResponse(w, r, http.StatusBadRequest, "INVALID_PARAMETER",
				"Invalid latitude. Must be between -90 and 90", map[string]interface{}{
					"parameter": "lat",
					"value":     latValue,
				})
			return
		}

		lng, lngValue, ok, err := parseQueryFloat(query, "lng")
		if !ok {
			writeErrorResponse(w, r, http.StatusBadRequest, "MISSING_PARAMETER",
				"Missing required parameter: lng", nil)
			return
		}
		if err != nil || lng < -180 || lng > 180 {
			writeErrorResponse(w, r, http.StatusBadRequest, "INVALID_PARAMETER",
				"Invalid longitude. Must be between -180 and 180", map[string]interface{}{
					"parameter": "lng",
					"value":     lngValue,
				})
			return
		}

		altitude := 0.0
		var altitudeValue string
		if altitude, altitudeValue, ok, err = parseQueryFloat(query, "alt"); ok {
			if err != nil {
				writeErrorResponse(w, r, http.StatusBadRequest, "INVALID_PARAMETER",
					"Invalid altitude format", map[string]interface{}{
						"parameter": "alt",
						"value":     altitudeValue,
					})
				return
			}
		}

		// count stays 0 for a single-moment request.
		count, stepMinutes := 0, 0
		if query.Has("count") || query.Has("step_minutes") {
			for _, p := range []struct {
				name  string
				max   int
				value *int
			}{
				{"count", maxSkyViewSteps, &count},
				{"step_minutes", maxSkyViewStepMinutes, &stepMinutes},
			} {
				raw := queryValue(query, p.name)
				n, err := strconv.Atoi(raw)
				if err != nil || n < 1 || n > p.max {
					writeErrorResponse(w, r, http.StatusBadRequest, "INVALID_PARAMETER",
						fmt.Sprintf("Invalid %s. Must be a whole number between 1 and %d", p.name, p.max),
						map[string]interface{}{
							"parameter": p.name,
							"value":     raw,
						})
					return
				}
				*p.value = n
			}
		}

		timezone := queryValue(query, "tz")
		if timezone == "" {
			timezone = "UTC"
		}

		observer := skyview.Observer{
			Latitude:  lat,
			Longitude: lng,
			Altitude:  altitude,
			Timezone:  timezone,
		}

		ctx, cancel := context.WithTimeout(r.Context(), 30*time.Second)
		defer cancel()

		service := skyview.NewSkyViewService(g.ephemerisProvider)
		snapshots := make([]*skyview.SkyViewResponse, max(count, 1))
		for i := range snapshots {
			moment := observationTime.Add(time.Duration(i*stepMinutes) * time.Minute)
			snapshots[i], err = service.GetSkyView(ctx, observer, moment)
			if err != nil {
				logger.Error("Failed to get sky view", "error", err,
					"lat", lat, "lng", lng, "time", moment)
				writeErrorResponse(w, r, http.StatusInternalServerError, "SKYVIEW_ERROR",
					"Failed to calculate sky view data", map[string]interface{}{
						"error": err.Error(),
					})
				return
			}
		}

		var payload interface{} = snapshots[0]
		if count > 0 {
			payload = skyViewSeries{StepMinutes: stepMinutes, Snapshots: snapshots}
		}

		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "public, max-age=300")

		if err := json.NewEncoder(w).Encode(payload); err != nil {
			logger.Error("Failed to encode sky view response", "error", err)
			writeErrorResponse(w, r, http.StatusInternalServerError, "ENCODING_ERROR",
				"Failed to encode response", nil)
			return
		}

		logger.Debug("Sky view request completed",
			"lat", lat, "lng", lng, "time", observationTime,
			"snapshots", len(snapshots), "visible_bodies", len(snapshots[0].VisibleBodies))
	}
}

func parseSkyViewObservationTime(dateStr, timeStr string, fallback time.Time) (time.Time, error) {
	dateStr = strings.TrimSpace(dateStr)
	timeStr = strings.TrimSpace(timeStr)

	if dateStr == "" {
		if timeStr != "" {
			return time.Time{}, fmt.Errorf("time %q given without date", timeStr)
		}
		return fallback, nil
	}
	if timeStr != "" {
		return time.Parse("2006-01-02T15:04:05", dateStr+"T"+timeStr)
	}
	return time.Parse("2006-01-02", dateStr)
}

// SkyViewHandler returns the /api/v1/sky-view handler, so it can be served without binding a port.
func (g *GatewayServer) SkyViewHandler() http.HandlerFunc {
	return g.handleSkyView()
}
