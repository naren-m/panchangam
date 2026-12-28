package cache

import (
	"context"
	"testing"
	"time"
)

func TestRedisCacheSetRejectsNilData(t *testing.T) {
	cache := &RedisCache{ttl: time.Minute}

	err := cache.Set(context.Background(), "nil-entry", nil)

	if err == nil {
		t.Fatal("expected nil cache data to return an error")
	}
	if err != errNilData { // no key: it holds a date and a place
		t.Fatalf("expected %v, got %v", errNilData, err)
	}
}

func TestRedisCacheSetRejectsUninitializedClient(t *testing.T) {
	cache := &RedisCache{ttl: time.Minute}

	err := cache.Set(context.Background(), "valid-entry", &PanchangamCacheData{
		Date: "2026-06-05",
	})

	requireUninitializedCacheError(t, err)
}
