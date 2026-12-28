package cache

import "testing"

func TestGenerateCacheKeyCarriesVersion(t *testing.T) {
	key := (&RedisCache{}).GenerateCacheKey("2026-08-28", "India", "Drik", "en", 17.385, 78.4867)

	want := "panchangam:v3:2026-08-28:India:Drik:17.3850:78.4867"
	if key != want {
		t.Fatalf("cache key %q, want %q", key, want)
	}
	tamil := (&RedisCache{}).GenerateCacheKey("2026-08-28", "India", "Drik", "ta", 17.385, 78.4867)
	if tamil != want+":ta" {
		t.Fatalf("cache key %q, want %q", tamil, want+":ta")
	}
}
