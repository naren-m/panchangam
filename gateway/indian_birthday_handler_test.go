package gateway

import (
	"bytes"
	"context"
	"encoding/json"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"runtime"
	"strings"
	"testing"
	"time"

	"github.com/naren-m/panchangam/observability"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"go.opentelemetry.io/otel"
	sdktrace "go.opentelemetry.io/otel/sdk/trace"
	"go.opentelemetry.io/otel/sdk/trace/tracetest"
)

const birthdayBody = `{"birth_date":"2016-08-20","birth_time":"10:30","timezone":"Asia/Kolkata",` +
	`"birth_place":{"lat":17.385,"lng":78.4867},` +
	`"residence":{"lat":17.385,"lng":78.4867,"timezone":"Asia/Kolkata"},"years":%YEARS%}`

func fixBirthdayClock(t *testing.T) {
	t.Helper()
	old := birthdayNow
	birthdayNow = func() time.Time { return time.Date(2026, 12, 26, 9, 0, 0, 0, time.UTC) }
	t.Cleanup(func() { birthdayNow = old })
}

func postBirthday(body string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(http.MethodPost, "/api/v1/indian-birthday", strings.NewReader(body))
	w := httptest.NewRecorder()
	(&GatewayServer{}).handleIndianBirthday()(w, req)
	return w
}

func TestHandleIndianBirthday(t *testing.T) {
	fixBirthdayClock(t)
	withYears := func(y string) string { return strings.Replace(birthdayBody, "%YEARS%", y, 1) }

	withFrom := func(from, years string) string {
		return strings.Replace(withYears(years), `{`, `{"from":`+from+`,`, 1)
	}
	// Born in Hyderabad, living in San Francisco.
	inSF := func(body string) string {
		return strings.Replace(body, `"residence":{"lat":17.385,"lng":78.4867,"timezone":"Asia/Kolkata"}`,
			`"residence":{"lat":37.7749,"lng":-122.4194,"timezone":"America/Los_Angeles"}`, 1)
	}
	sfDates := []string{"2027-08-18", "2028-08-06", "2029-08-25", "2030-08-14", "2031-08-04"}

	cases := []struct {
		name         string
		now          time.Time // clock for this case; zero keeps the fixed one
		wantAfter    string    // every returned date is later than this
		wantFirst    string    // first returned date
		method       string
		query        string
		body         string
		wantStatus   int
		wantParam    string   // parameter named in a 400
		secrets      []string // values the response must not repeat
		wantDates    []string
		wantRule     string
		wantWarnings int
		maxDuration  time.Duration
	}{
		{name: "five years by default", body: strings.Replace(withYears("5"), `,"years":5`, "", 1),
			wantStatus: 200, wantDates: []string{"2027-08-19", "2028-08-07", "2029-08-26", "2030-08-15", "2031-08-04"},
			wantRule: "tithi_at_sunrise"},
		{name: "empty from is the same as none", body: withFrom(`""`, "5"),
			wantStatus: 200, wantDates: []string{"2027-08-19", "2028-08-07", "2029-08-26", "2030-08-15", "2031-08-04"},
			wantRule: "tithi_at_sunrise"},
		{name: "from a set day, clock before it", body: inSF(withFrom(`"2027-01-01"`, "5")),
			now: time.Date(2020, 3, 1, 0, 0, 0, 0, time.UTC), wantStatus: 200, wantDates: sfDates, wantRule: "tithi_at_sunrise"},
		{name: "from a set day, clock after it", body: inSF(withFrom(`"2027-01-01"`, "5")),
			now: time.Date(2040, 11, 30, 0, 0, 0, 0, time.UTC), wantStatus: 200, wantDates: sfDates, wantRule: "tithi_at_sunrise"},
		{name: "from 1 January keeps the previous year's January birthday",
			body:       strings.Replace(withFrom(`"2027-01-01"`, "2"), "2016-08-20", "2014-12-22", 1),
			wantStatus: 200, wantFirst: "2027-01-08"},
		{name: "from before the birth date", body: withFrom(`"2015-01-01"`, "3"), wantStatus: 200, wantAfter: "2016-08-20"},
		{name: "from on the birth date", body: withFrom(`"2016-08-20"`, "3"), wantStatus: 200, wantAfter: "2016-08-20"},
		{name: "from in the wrong format", body: withFrom(`"03/04/2027"`, "1"),
			wantStatus: 400, wantParam: "from", secrets: []string{"03/04/2027"}},
		{name: "from is an impossible date", body: withFrom(`"2027-02-30"`, "1"),
			wantStatus: 400, wantParam: "from", secrets: []string{"2027-02-30"}},
		{name: "from is not a string", body: withFrom(`20270304`, "1"),
			wantStatus: 400, wantParam: "from", secrets: []string{"20270304"}},
		{name: "from before 1900", body: withFrom(`"1899-12-31"`, "1"),
			wantStatus: 400, wantParam: "from", secrets: []string{"1899-12-31"}},
		{name: "from over a century ahead", body: withFrom(`"2127-01-01"`, "1"),
			wantStatus: 400, wantParam: "from", secrets: []string{"2127-01-01"}},
		{name: "twenty years under two seconds", body: withYears("20"), wantStatus: 200, maxDuration: 2 * time.Second},
		{name: "unknown birth time warns",
			body:       `{"birth_date":"2016-08-20","timezone":"Asia/Kolkata","birth_place":{"lat":17.385,"lng":78.4867},"residence":{"lat":17.385,"lng":78.4867,"timezone":"Asia/Kolkata"},"years":1}`,
			wantStatus: 200, wantWarnings: 1},
		{name: "get is refused", method: http.MethodGet, wantStatus: 405},
		{name: "query string refused", query: "?birth_date=1999-01-02", body: withYears("1"), wantStatus: 400, secrets: []string{"1999-01-02"}},
		{name: "name field rejected", body: strings.Replace(withYears("1"), `{`, `{"name":"Asha Rao",`, 1),
			wantStatus: 400, secrets: []string{"Asha Rao", "name"}},
		{name: "unknown field rejected", body: strings.Replace(withYears("1"), `{`, `{"nickname":"zzqx",`, 1),
			wantStatus: 400, secrets: []string{"zzqx", "nickname"}},
		{name: "malformed json", body: `{"birth_date":"1987-03-04"`, wantStatus: 400, secrets: []string{"1987-03-04"}},
		{name: "trailing data", body: withYears("1") + `{}`, wantStatus: 400},
		{name: "oversized body", body: `{"birth_date":"` + strings.Repeat("9", maxBirthdayBodyBytes) + `"}`, wantStatus: 413},
		{name: "bad birth date", body: strings.Replace(withYears("1"), "2016-08-20", "2016-13-45", 1),
			wantStatus: 400, wantParam: "birth_date", secrets: []string{"2016-13-45"}},
		{name: "future birth date", body: strings.Replace(withYears("1"), "2016-08-20", "2031-02-03", 1),
			wantStatus: 400, wantParam: "birth_date", secrets: []string{"2031-02-03"}},
		{name: "bad birth time", body: strings.Replace(withYears("1"), "10:30", "25:61", 1),
			wantStatus: 400, wantParam: "birth_time", secrets: []string{"25:61"}},
		{name: "bad timezone", body: strings.Replace(withYears("1"), `"timezone":"Asia/Kolkata","birth_place"`, `"timezone":"Mars/Olympus","birth_place"`, 1),
			wantStatus: 400, wantParam: "timezone", secrets: []string{"Mars/Olympus"}},
		{name: "birth latitude out of range", body: strings.Replace(withYears("1"), "17.385,\"lng\":78.4867},\"res", "917.385,\"lng\":78.4867},\"res", 1),
			wantStatus: 400, wantParam: "birth_place", secrets: []string{"917.385"}},
		{name: "missing residence", body: `{"birth_date":"2016-08-20","timezone":"Asia/Kolkata","birth_place":{"lat":17.385,"lng":78.4867}}`,
			wantStatus: 400, wantParam: "residence"},
		{name: "bad residence timezone", body: strings.Replace(withYears("1"), `"residence":{"lat":17.385,"lng":78.4867,"timezone":"Asia/Kolkata"}`, `"residence":{"lat":17.385,"lng":78.4867,"timezone":"Nowhere/City"}`, 1),
			wantStatus: 400, wantParam: "residence.timezone", secrets: []string{"Nowhere/City"}},
		{name: "years too large", body: withYears("21"), wantStatus: 400, wantParam: "years"},
		{name: "years zero", body: withYears("0"), wantStatus: 400, wantParam: "years"},
	}

	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			if !c.now.IsZero() {
				fixed := birthdayNow
				birthdayNow = func() time.Time { return c.now }
				defer func() { birthdayNow = fixed }()
			}
			method := c.method
			if method == "" {
				method = http.MethodPost
			}
			req := httptest.NewRequest(method, "/api/v1/indian-birthday"+c.query, strings.NewReader(c.body))
			w := httptest.NewRecorder()
			start := time.Now()
			(&GatewayServer{}).handleIndianBirthday()(w, req)
			elapsed := time.Since(start)

			require.Equal(t, c.wantStatus, w.Code, w.Body.String())
			if c.maxDuration > 0 {
				assert.Less(t, elapsed, c.maxDuration)
			}
			for _, s := range c.secrets {
				assert.NotContains(t, w.Body.String(), s)
			}
			if c.wantParam != "" {
				var e APIError
				require.NoError(t, json.Unmarshal(w.Body.Bytes(), &e))
				assert.Equal(t, c.wantParam, e.Error.Details["parameter"])
			}
			if c.wantStatus != 200 {
				return
			}
			var resp indianBirthdayResponse
			require.NoError(t, json.Unmarshal(w.Body.Bytes(), &resp))
			assert.Equal(t, "no-store", w.Header().Get("Cache-Control"))
			assert.Len(t, resp.Warnings, c.wantWarnings)
			if c.wantFirst != "" {
				require.NotEmpty(t, resp.Birthdays)
				assert.Equal(t, c.wantFirst, resp.Birthdays[0].Date)
			}
			if c.wantAfter != "" {
				require.NotEmpty(t, resp.Birthdays)
				for _, b := range resp.Birthdays {
					assert.Greater(t, b.Date, c.wantAfter)
				}
			}
			if c.wantDates != nil {
				var got []string
				for _, b := range resp.Birthdays {
					got = append(got, b.Date)
				}
				assert.Equal(t, c.wantDates, got)
				assert.Equal(t, c.wantRule, resp.Birthdays[0].Rule)
				assert.Equal(t, 17, resp.Birth.Tithi.Number)
				assert.Equal(t, "Krishna", resp.Birth.Tithi.Paksha)
				assert.Equal(t, "Shravana", resp.Birth.LunarMonth)
				assert.Equal(t, 25, resp.Birth.Nakshatra.Number)
			}
		})
	}
}

func TestIndianBirthdayLeavesNoBirthDataInLogsOrTraces(t *testing.T) {
	fixBirthdayClock(t)

	var logs bytes.Buffer
	oldLogger := logger
	// Leave out the values the log takes from the clock, which can match a secret by chance: a time
	// stamp such as 17:10:30 holds "10:30", and a duration such as 17.385ms holds "17.385".
	// request_id is also from the clock but stays: it is digits only, so no secret can match it.
	logger = slog.New(slog.NewTextHandler(&logs, &slog.HandlerOptions{
		Level: slog.LevelDebug,
		ReplaceAttr: func(groups []string, a slog.Attr) slog.Attr {
			if len(groups) == 0 && (a.Key == slog.TimeKey || a.Key == "duration") {
				return slog.Attr{}
			}
			return a
		},
	}))
	t.Cleanup(func() { logger = oldLogger })

	// The first Observer() call installs a global tracer provider; do it before installing ours.
	observer := observability.Observer()
	exporter := tracetest.NewInMemoryExporter()
	oldTP := otel.GetTracerProvider()
	otel.SetTracerProvider(sdktrace.NewTracerProvider(sdktrace.WithSyncer(exporter)))
	t.Cleanup(func() { otel.SetTracerProvider(oldTP) })

	// Control: a span from the same observer is exported, so an empty result below means something.
	_, control := observer.CreateSpan(context.Background(), "control")
	control.End()
	require.Len(t, exporter.GetSpans(), 1)
	exporter.Reset()

	body := strings.Replace(strings.Replace(birthdayBody, "%YEARS%", "3", 1), `{`, `{"from":"2027-03-05",`, 1)
	req := httptest.NewRequest(http.MethodPost, "/api/v1/indian-birthday", strings.NewReader(body))
	w := httptest.NewRecorder()
	// Same chain as production, so the logging middleware runs too.
	loggingMiddleware((&GatewayServer{}).handleIndianBirthday()).ServeHTTP(w, req)
	require.Equal(t, http.StatusOK, w.Code, w.Body.String())

	// A misdirected query string is refused, but the log line must not repeat it.
	qreq := httptest.NewRequest(http.MethodPost, indianBirthdayPath+"?birth_date=1999-01-02", strings.NewReader(body))
	qw := httptest.NewRecorder()
	loggingMiddleware((&GatewayServer{}).handleIndianBirthday()).ServeHTTP(qw, qreq)
	require.Equal(t, http.StatusBadRequest, qw.Code)

	secrets := []string{"1999-01-02", "2016-08-20", "10:30", "17.385", "78.4867", "Asia/Kolkata", "2027-03-05"}
	assert.Contains(t, logs.String(), "HTTP request", "the request log line must exist for this check to mean anything")
	for _, s := range secrets {
		assert.NotContains(t, logs.String(), s)
	}
	spans := exporter.GetSpans()
	assert.Empty(t, spans, "the birthday calculation must not record spans")
	for _, span := range spans {
		assert.NotContains(t, span.Name, "2016")
		for _, a := range span.Attributes {
			for _, s := range secrets {
				assert.NotContains(t, a.Value.String(), s)
			}
		}
	}
}

func TestIndianBirthdayDoesNotLeakGoroutines(t *testing.T) {
	fixBirthdayClock(t)
	body := strings.Replace(birthdayBody, "%YEARS%", "1", 1)
	require.Equal(t, http.StatusOK, postBirthday(body).Code) // warm up lazy global goroutines

	before := runtime.NumGoroutine()
	for i := 0; i < 10; i++ {
		require.Equal(t, http.StatusOK, postBirthday(body).Code)
	}
	// Closed caches stop their cleanup goroutine asynchronously, so allow a moment.
	assert.Eventually(t, func() bool { return runtime.NumGoroutine() <= before+2 }, 2*time.Second, 20*time.Millisecond,
		"goroutines grew from %d to %d after 10 requests", before, runtime.NumGoroutine())
}
