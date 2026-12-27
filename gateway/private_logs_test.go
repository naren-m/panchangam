package gateway

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"regexp"
	"strings"
	"testing"
	"time"

	"github.com/go-redis/redis/v8"
	"github.com/naren-m/panchangam/astronomy/ephemeris"
	"github.com/naren-m/panchangam/cache"
	"github.com/naren-m/panchangam/observability"
	ppb "github.com/naren-m/panchangam/proto"
	"github.com/naren-m/panchangam/services/panchangam"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"google.golang.org/grpc"
	"google.golang.org/grpc/credentials/insecure"
)

const (
	privateRequestEnv = "PANCHANGAM_TEST_PRIVATE_REQUEST"
	privateGatewayEnv = "PANCHANGAM_TEST_PRIVATE_GATEWAY"
)

// The clock writes these: the time of day can match an asked time by chance, and a
// fraction of a second a coordinate. Ids are random digits.
var fromTheClock = regexp.MustCompile(
	`(?m)^\d{4}/\d\d/\d\d \d\d:\d\d:\d\d|"(Start|End)?Time": "[^"]*"|\b(time|duration|timestamp|request_id|correlation_id)=\S+|"(SpanID|TraceID|error\.correlation_id)": "[^"]*"`)

// Everything the gateway and the gRPC server print, logs and traces, for one
// request each. The request runs in a child process with the real loggers and the
// real trace exporter, because those write to the process's own output.
func TestNoRequestDataIsPrinted(t *testing.T) {
	const day, sky = "/api/v1/panchangam", "/api/v1/sky-view"
	tests := []struct {
		name, path, query string
		gateway           string // "", or what is different about this gateway
		status            int
		says              string // proves that the case reached the log line it is about
		secrets           []string
	}{
		{"a day", day, "date=2014-11-13&lat=16.5062&lng=80.6482&tz=Asia/Kolkata", "", 200, "Panchangam response prepared",
			[]string{"2014-11-1", "16.5062", "80.6482", "Kolkata", "245697"}},
		{"a sky", sky, "date=2014-11-13&time=03:31:07&lat=16.5062&lng=80.6482&tz=Asia/Kolkata", "", 200, "HTTP request",
			[]string{"2014-11-1", "03:31", "16.5062", "80.6482", "Kolkata", "245697"}},
		{"a day with no sunset", day, "date=2027-06-17&lat=64.1466&lng=-21.9426&tz=Atlantic/Reykjavik", "", 500, "no sunrise and sunset",
			[]string{"2027-06-1", "64.1466", "21.9426", "Reykjavik", "246157"}},
		{"a sky with no sunset", sky, "date=2027-06-17&time=03:31:07&lat=64.1466&lng=-21.9426&tz=Atlantic/Reykjavik", "", 200, "Tithi changes are not available",
			[]string{"2027-06-1", "03:31", "64.1466", "21.9426", "Reykjavik", "246157"}},
		{"a polar night", sky, "date=2014-12-13&time=03:31:07&lat=78.2232&lng=15.6267&tz=Arctic/Longyearbyen", "", 200, "Tithi changes are not available",
			[]string{"2014-12-1", "03:31", "78.2232", "15.6267", "Longyearbyen", "245700"}},
		{"a zone far from the place", day, "date=2014-11-13&lat=16.5062&lng=80.6482&tz=America/Lima", "", 200, "Timezone validation warning",
			[]string{"2014-11-1", "16.51", "80.65", "Lima"}},
		{"a malformed date", day, "date=2014-13-45&lat=16.5062&lng=80.6482&tz=Asia/Kolkata", "", 400, "Date parsing failed",
			[]string{"2014-13", "16.5062", "80.6482", "Kolkata"}},
		{"a malformed zone", day, "date=2014-11-13&lat=16.5062&lng=80.6482&tz=Asia/Kolkatta", "", 400, "Timezone parsing failed",
			[]string{"2014-11-1", "16.5062", "80.6482", "Kolkatta"}},
		{"a malformed place", day, "date=2014-11-13&lat=165.062&lng=80.6482&tz=Asia/Kolkata", "", 400, "validation failed",
			[]string{"2014-11-1", "165.062", "80.6482", "Kolkata"}},
		{"a malformed time", sky, "date=2014-11-13&time=03:71:07&lat=16.5062&lng=80.6482&tz=Asia/Kolkata", "", 400, "HTTP request",
			[]string{"2014-11-1", "03:71", "16.5062", "80.6482", "Kolkata"}},
		// Storing an answer fails today, and the error is logged.
		{"a day with a cache", day, "date=2014-11-13&lat=16.5062&lng=80.6482&tz=Asia/Kolkata", "cache", 200, "Cache set error",
			[]string{"2014-11-1", "16.5062", "80.6482", "Kolkata", "245697"}},
		{"a sky that fails", sky, "date=2014-11-13&time=03:31:07&lat=16.5062&lng=80.6482&tz=Asia/Kolkata", "no ephemeris", 500, "Failed to get sky view",
			[]string{"2014-11-1", "03:31", "16.5062", "80.6482", "Kolkata"}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			child := exec.Command(os.Args[0], "-test.run=^TestPrivateRequestChild$")
			child.Env = append(os.Environ(), privateRequestEnv+"="+tt.path+"?"+tt.query, privateGatewayEnv+"="+tt.gateway)
			raw, err := child.CombinedOutput()
			require.NoError(t, err)
			printed := string(raw)

			assert.Contains(t, printed, fmt.Sprintf("answered %d\n", tt.status))
			assert.Contains(t, printed, tt.says)
			// a request that the gateway refuses or fails by itself makes no trace
			if tt.status == http.StatusOK || tt.path == day {
				assert.Contains(t, printed, `"SpanContext"`, "traces are printed too, or this check means less")
			}
			// The clock is cut from the few lines that hold a secret, not from all 100,000: with -race that took ten seconds.
			for line := range strings.Lines(printed) {
				for _, secret := range tt.secrets {
					if strings.Contains(line, secret) {
						assert.NotContains(t, fromTheClock.ReplaceAllString(line, ""), secret)
					}
				}
			}
		})
	}
}

// failingEphemeris has no positions. Anything else that is asked of it panics.
type failingEphemeris struct{ ephemeris.EphemerisProvider }

func (failingEphemeris) GetPlanetaryPositions(context.Context, ephemeris.JulianDay) (*ephemeris.PlanetaryPositions, error) {
	return nil, errors.New("no positions")
}

// TestPrivateRequestChild is the child process of the test above, not a test of its own.
func TestPrivateRequestChild(t *testing.T) {
	target := os.Getenv(privateRequestEnv)
	if target == "" {
		t.Skip("runs only as a child process")
	}
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	require.NoError(t, err)
	server := grpc.NewServer(grpc.ChainUnaryInterceptor(observability.UnaryServerInterceptor(), observability.RecoveryUnaryInterceptor()))
	ppb.RegisterPanchangamServer(server, panchangam.NewPanchangamServer())
	go func() { _ = server.Serve(listener) }()
	defer server.Stop()
	conn, err := grpc.NewClient(listener.Addr().String(), grpc.WithTransportCredentials(insecure.NewCredentials()))
	require.NoError(t, err)
	defer func() { _ = conn.Close() }()

	g := &GatewayServer{ephemerisProvider: ephemeris.NewSwissProvider()}
	switch os.Getenv(privateGatewayEnv) {
	case "cache":
		client := redis.NewClient(&redis.Options{})
		defer func() { _ = client.Close() }()
		client.AddHook(memoryRedis{})
		g.cache = cache.NewRedisCacheWithClient(client, time.Hour)
	case "no ephemeris":
		g.ephemerisProvider = failingEphemeris{}
	}
	mux := http.NewServeMux()
	mux.HandleFunc("/api/v1/panchangam", g.handlePanchangam(ppb.NewPanchangamClient(conn)))
	mux.HandleFunc("/api/v1/sky-view", g.handleSkyView())
	w := httptest.NewRecorder()
	loggingMiddleware(mux).ServeHTTP(w, httptest.NewRequest(http.MethodGet, target, nil))

	require.NoError(t, observability.Observer().Shutdown(context.Background())) // prints what is left of the traces
	fmt.Printf("\nanswered %d\n", w.Code)
}
