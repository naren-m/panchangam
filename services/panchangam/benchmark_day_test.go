package panchangam

import (
	"context"
	"testing"

	ppb "github.com/naren-m/panchangam/proto"
)

// BenchmarkDayRequest times one full day request on a cold ephemeris cache.
func BenchmarkDayRequest(b *testing.B) {
	req := &ppb.GetPanchangamRequest{
		Date:      "2026-08-28",
		Latitude:  17.385,
		Longitude: 78.4867,
		Timezone:  "Asia/Kolkata",
		Region:    "India",
	}
	ctx := context.Background()

	b.ReportAllocs()
	for i := 0; i < b.N; i++ {
		b.StopTimer()
		server := NewPanchangamServer()
		b.StartTimer()

		resp, err := server.Get(ctx, req)
		if err != nil {
			b.Fatalf("day request failed: %v", err)
		}
		if resp.PanchangamData == nil {
			b.Fatal("day request returned no data")
		}
	}
}
