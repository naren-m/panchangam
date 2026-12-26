package gateway

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/naren-m/panchangam/astronomy/ephemeris"
	"github.com/naren-m/panchangam/services/skyview"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestHandleSkyView_InvalidParameters(t *testing.T) {
	tests := []struct {
		name           string
		target         string
		expectedCode   string
		expectedMsg    string
		expectedParam  string
		expectedValue  string
		expectedStatus int
	}{
		{
			name:           "invalid latitude",
			target:         "/api/v1/sky-view?lat=bad&lng=77.5946",
			expectedMsg:    "Invalid latitude. Must be between -90 and 90",
			expectedParam:  "lat",
			expectedValue:  "bad",
			expectedStatus: http.StatusBadRequest,
		},
		{
			name:           "invalid longitude",
			target:         "/api/v1/sky-view?lat=12.9716&lng=bad",
			expectedMsg:    "Invalid longitude. Must be between -180 and 180",
			expectedParam:  "lng",
			expectedValue:  "bad",
			expectedStatus: http.StatusBadRequest,
		},
		{
			name:           "invalid altitude",
			target:         "/api/v1/sky-view?lat=12.9716&lng=77.5946&alt=bad",
			expectedMsg:    "Invalid altitude format",
			expectedParam:  "alt",
			expectedValue:  "bad",
			expectedStatus: http.StatusBadRequest,
		},
		{
			name:           "time without date",
			target:         "/api/v1/sky-view?lat=12.9716&lng=77.5946&time=12:00:00",
			expectedCode:   "INVALID_DATETIME",
			expectedMsg:    "Invalid date/time format. Expected: date=YYYY-MM-DD&time=HH:MM:SS",
			expectedParam:  "time",
			expectedValue:  "12:00:00",
			expectedStatus: http.StatusBadRequest,
		},
		{
			name:           "count over the limit",
			target:         "/api/v1/sky-view?lat=12.9716&lng=77.5946&count=289&step_minutes=5",
			expectedMsg:    "Invalid count. Must be a whole number between 1 and 288",
			expectedParam:  "count",
			expectedValue:  "289",
			expectedStatus: http.StatusBadRequest,
		},
		{
			name:           "zero count",
			target:         "/api/v1/sky-view?lat=12.9716&lng=77.5946&count=0&step_minutes=5",
			expectedMsg:    "Invalid count. Must be a whole number between 1 and 288",
			expectedParam:  "count",
			expectedValue:  "0",
			expectedStatus: http.StatusBadRequest,
		},
		{
			name:           "step without count",
			target:         "/api/v1/sky-view?lat=12.9716&lng=77.5946&step_minutes=5",
			expectedMsg:    "Invalid count. Must be a whole number between 1 and 288",
			expectedParam:  "count",
			expectedValue:  "",
			expectedStatus: http.StatusBadRequest,
		},
		{
			name:           "count without step",
			target:         "/api/v1/sky-view?lat=12.9716&lng=77.5946&count=5",
			expectedMsg:    "Invalid step_minutes. Must be a whole number between 1 and 1440",
			expectedParam:  "step_minutes",
			expectedValue:  "",
			expectedStatus: http.StatusBadRequest,
		},
		{
			name:           "negative step",
			target:         "/api/v1/sky-view?lat=12.9716&lng=77.5946&count=5&step_minutes=-10",
			expectedMsg:    "Invalid step_minutes. Must be a whole number between 1 and 1440",
			expectedParam:  "step_minutes",
			expectedValue:  "-10",
			expectedStatus: http.StatusBadRequest,
		},
		{
			name:           "step over the limit",
			target:         "/api/v1/sky-view?lat=12.9716&lng=77.5946&count=5&step_minutes=1441",
			expectedMsg:    "Invalid step_minutes. Must be a whole number between 1 and 1440",
			expectedParam:  "step_minutes",
			expectedValue:  "1441",
			expectedStatus: http.StatusBadRequest,
		},
		{
			name:           "step not a number",
			target:         "/api/v1/sky-view?lat=12.9716&lng=77.5946&count=5&step_minutes=ten",
			expectedMsg:    "Invalid step_minutes. Must be a whole number between 1 and 1440",
			expectedParam:  "step_minutes",
			expectedValue:  "ten",
			expectedStatus: http.StatusBadRequest,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			server := &GatewayServer{ephemerisProvider: skyViewValidationProvider{}}
			handler := server.handleSkyView()

			req := httptest.NewRequest(http.MethodGet, tt.target, nil)
			w := httptest.NewRecorder()

			handler(w, req)

			assert.Equal(t, tt.expectedStatus, w.Code)

			var errResp APIError
			require.NoError(t, json.Unmarshal(w.Body.Bytes(), &errResp))
			wantCode := tt.expectedCode
			if wantCode == "" {
				wantCode = "INVALID_PARAMETER"
			}
			assert.Equal(t, wantCode, errResp.Error.Code)
			assert.Equal(t, tt.expectedMsg, errResp.Error.Message)
			if tt.expectedCode != "" {
				// INVALID_DATETIME details are keyed by the parameter name itself.
				assert.Equal(t, tt.expectedValue, errResp.Error.Details[tt.expectedParam])
				return
			}
			assert.Equal(t, tt.expectedParam, errResp.Error.Details["parameter"])
			assert.Equal(t, tt.expectedValue, errResp.Error.Details["value"])
		})
	}
}

func TestHandleSkyView_Snapshots(t *testing.T) {
	start := time.Date(2026, time.August, 28, 6, 30, 0, 0, time.UTC)
	tests := []struct {
		name  string
		query string
		count int // 0 means a single-moment response
		step  int
	}{
		{name: "single moment"},
		{name: "three steps", query: "&count=3&step_minutes=10", count: 3, step: 10},
		{name: "at the limit", query: "&count=288&step_minutes=5", count: 288, step: 5},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			server := &GatewayServer{ephemerisProvider: ephemeris.NewSwissProvider()}
			req := httptest.NewRequest(http.MethodGet,
				"/api/v1/sky-view?lat=17.385&lng=78.4867&date=2026-08-28&time=06:30:00"+tt.query, nil)
			w := httptest.NewRecorder()
			server.handleSkyView()(w, req)
			require.Equal(t, http.StatusOK, w.Code, w.Body.String())

			var got struct {
				skyview.SkyViewResponse
				StepMinutes int                       `json:"step_minutes"`
				Snapshots   []skyview.SkyViewResponse `json:"snapshots"`
			}
			require.NoError(t, json.Unmarshal(w.Body.Bytes(), &got))
			require.Len(t, got.Snapshots, tt.count)
			assert.Equal(t, tt.step, got.StepMinutes)
			if tt.count == 0 {
				assert.True(t, start.Equal(got.Timestamp))
				assert.NotEmpty(t, got.Bodies)
				require.NotNil(t, got.SuryaSiddhanta)
				assert.InDelta(t, 311.651, got.SuryaSiddhanta.Moon, 0.01)
				assert.Contains(t, w.Body.String(), `"surya_siddhanta":{"sun_longitude":`)
				return
			}
			for i, snapshot := range got.Snapshots {
				want := start.Add(time.Duration(i*tt.step) * time.Minute)
				assert.True(t, want.Equal(snapshot.Timestamp), "snapshot %d at %s", i, snapshot.Timestamp)
				assert.NotEmpty(t, snapshot.Bodies)
				require.NotNil(t, snapshot.SuryaSiddhanta, "snapshot %d", i)
			}
		})
	}
}

func TestParseSkyViewObservationTime(t *testing.T) {
	fallback := time.Date(2026, time.June, 5, 12, 30, 0, 0, time.UTC)

	tests := []struct {
		name      string
		date      string
		timeValue string
		want      time.Time
	}{
		{
			name: "uses fallback when date is empty",
			want: fallback,
		},
		{
			name: "parses date and trims whitespace",
			date: " 2024-06-21 ",
			want: time.Date(2024, time.June, 21, 0, 0, 0, 0, time.UTC),
		},
		{
			name:      "parses date time and trims whitespace",
			date:      " 2024-06-21 ",
			timeValue: " 18:30:45 ",
			want:      time.Date(2024, time.June, 21, 18, 30, 45, 0, time.UTC),
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := parseSkyViewObservationTime(tt.date, tt.timeValue, fallback)
			require.NoError(t, err)
			assert.Equal(t, tt.want, got)
		})
	}
}

func TestParseSkyViewObservationTimeRejectsInvalidInput(t *testing.T) {
	fallback := time.Date(2026, time.June, 5, 12, 30, 0, 0, time.UTC)

	tests := []struct {
		name      string
		date      string
		timeValue string
	}{
		{
			name: "invalid date",
			date: "2024-99-99",
		},
		{
			name:      "invalid date time",
			date:      "2024-06-21",
			timeValue: "bad",
		},
		{
			name:      "time without date",
			timeValue: "12:00:00",
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := parseSkyViewObservationTime(tt.date, tt.timeValue, fallback)
			require.Error(t, err)
		})
	}
}

type skyViewValidationProvider struct{}

func (skyViewValidationProvider) GetPlanetaryPositions(context.Context, ephemeris.JulianDay) (*ephemeris.PlanetaryPositions, error) {
	return nil, nil
}

func (skyViewValidationProvider) GetSunPosition(context.Context, ephemeris.JulianDay) (*ephemeris.SolarPosition, error) {
	return nil, nil
}

func (skyViewValidationProvider) GetMoonPosition(context.Context, ephemeris.JulianDay) (*ephemeris.LunarPosition, error) {
	return nil, nil
}

func (skyViewValidationProvider) IsAvailable(context.Context) bool {
	return true
}

func (skyViewValidationProvider) GetDataRange() (ephemeris.JulianDay, ephemeris.JulianDay) {
	return 0, 0
}

func (skyViewValidationProvider) GetHealthStatus(context.Context) (*ephemeris.HealthStatus, error) {
	return &ephemeris.HealthStatus{}, nil
}

func (skyViewValidationProvider) GetProviderName() string {
	return "sky-view-validation"
}

func (skyViewValidationProvider) GetVersion() string {
	return "test"
}

func (skyViewValidationProvider) Close() error {
	return nil
}
