package gateway

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestHandleEclipses(t *testing.T) {
	const milpitas = "&lat=37.43&lng=-121.9"
	tests := []struct {
		name   string
		method string
		query  string
		status int
		param  string // the refused parameter
		count  int
		seen   []bool // per eclipse; nil means no local block
	}{
		{name: "default count", query: "after=2026-12-27", status: http.StatusOK, count: 8},
		{name: "a year with nothing seen from the place", query: "after=2027-01-01T00:00:00Z&count=3" + milpitas,
			status: http.StatusOK, count: 3, seen: []bool{false, false, true}},
		{name: "after defaults to now", query: "count=1", status: http.StatusOK, count: 1},
		{name: "bad after", query: "after=soon", status: http.StatusBadRequest, param: "after"},
		{name: "after out of range", query: "after=2500-01-01", status: http.StatusBadRequest, param: "after"},
		{name: "count too large", query: "count=21", status: http.StatusBadRequest, param: "count"},
		{name: "count zero", query: "count=0", status: http.StatusBadRequest, param: "count"},
		{name: "lat alone", query: "lat=10", status: http.StatusBadRequest, param: "lng"},
		{name: "lng alone", query: "lng=10", status: http.StatusBadRequest, param: "lat"},
		{name: "lat out of range", query: "lat=91&lng=0", status: http.StatusBadRequest, param: "lat"},
		{name: "lng not a number", query: "lat=0&lng=NaN", status: http.StatusBadRequest, param: "lng"},
		{name: "wrong method", method: http.MethodPost, status: http.StatusMethodNotAllowed},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			method := tt.method
			if method == "" {
				method = http.MethodGet
			}
			w := httptest.NewRecorder()
			(&GatewayServer{}).EclipsesHandler()(w, httptest.NewRequest(method, "/api/v1/eclipses?"+tt.query, nil))
			require.Equal(t, tt.status, w.Code, w.Body.String())

			if tt.param != "" {
				var got APIError
				require.NoError(t, json.Unmarshal(w.Body.Bytes(), &got))
				assert.Equal(t, "INVALID_PARAMETER", got.Error.Code)
				assert.Equal(t, tt.param, got.Error.Details["parameter"])
				return
			}
			if tt.status != http.StatusOK {
				return
			}

			var got struct {
				Eclipses []map[string]any `json:"eclipses"`
			}
			require.NoError(t, json.Unmarshal(w.Body.Bytes(), &got))
			require.Len(t, got.Eclipses, tt.count)
			for i, eclipse := range got.Eclipses {
				for _, field := range []string{"body", "kind", "start", "middle", "end", "deepest", "best_place"} {
					assert.Contains(t, eclipse, field)
				}
				if tt.seen == nil {
					assert.NotContains(t, eclipse, "local")
					continue
				}
				local, ok := eclipse["local"].(map[string]any)
				require.True(t, ok)
				assert.Equal(t, tt.seen[i], local["visible"])
				_, hasMiddle := local["middle"]
				assert.Equal(t, tt.seen[i], hasMiddle)
			}
		})
	}
}
