package panchangam

import (
	"context"
	"testing"

	"github.com/naren-m/panchangam/astronomy"
	ppb "github.com/naren-m/panchangam/proto"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// madeUpNames fills all four lists with placeholders, not names of any language.
func madeUpNames() languageNames {
	out := languageNames{}
	for kind, names := range standardNames() {
		out[kind] = map[string]sourcedName{}
		for _, english := range names {
			out[kind][english] = sourcedName{name: "local " + english, source: "test fixture"}
		}
	}
	return out
}

func TestLanguageIsOfferedOnlyWhenCompleteAndSourced(t *testing.T) {
	server := NewPanchangamServer()
	req := &ppb.GetPanchangamRequest{Date: "2026-08-28", Latitude: 13.08, Longitude: 80.27, Timezone: "Asia/Kolkata"}
	english, err := server.Get(context.Background(), req)
	require.NoError(t, err)
	en := english.PanchangamData

	cases := []struct {
		name    string
		locale  string
		change  func(languageNames) // applied to the complete "xx" lists
		offered bool
	}{
		{"complete", "xx", nil, true},
		{"complete, with a country", "xx_IN", nil, true},
		{"complete, with a hyphen", "xx-IN", nil, true},
		{"another language", "yy", nil, false},
		{"tithi missing", "xx", func(n languageNames) { delete(n[astronomy.LimbTithi], "Amavasya") }, false},
		{"nakshatra missing", "xx", func(n languageNames) { delete(n[astronomy.LimbNakshatra], "Revati") }, false},
		{"yoga without a source", "xx", func(n languageNames) { n[astronomy.LimbYoga]["Indra"] = sourcedName{name: "local Indra"} }, false},
		{"karana without a name", "xx", func(n languageNames) { n[astronomy.LimbKarana]["Gara"] = sourcedName{source: "test fixture"} }, false},
		{"karana under another spelling", "xx", func(n languageNames) {
			n[astronomy.LimbKarana]["Garaja"] = n[astronomy.LimbKarana]["Gara"]
			delete(n[astronomy.LimbKarana], "Gara")
		}, false},
	}
	for _, c := range cases {
		names := madeUpNames()
		if c.change != nil {
			c.change(names)
		}
		server.nameTables = map[string]languageNames{"xx": names}
		req.Locale = c.locale
		resp, err := server.Get(context.Background(), req)
		require.NoError(t, err, c.name)
		got := resp.PanchangamData

		if !c.offered {
			assert.Equal(t, []string{en.Tithi, en.Nakshatra, en.Yoga, en.Karana},
				[]string{got.Tithi, got.Nakshatra, got.Yoga, got.Karana}, c.name)
			assert.Equal(t, en.LimbIntervals[0].Name, got.LimbIntervals[0].Name, c.name)
			continue
		}
		assert.Contains(t, got.Tithi, "local ", c.name)
		assert.Equal(t, "local "+en.Nakshatra, got.Nakshatra, c.name)
		assert.Equal(t, "local "+en.Yoga, got.Yoga, c.name)
		assert.Equal(t, "local "+en.Karana, got.Karana, c.name)
		for _, interval := range got.LimbIntervals {
			assert.Contains(t, interval.Name, "local ", c.name)
		}
	}

	// No list has a source yet, so a new server answers in English for every language.
	for _, locale := range []string{"ta", "ml", "bn", "gu", "mr", "hi"} {
		assert.Nil(t, offeredNames(NewPanchangamServer().nameTables, locale), locale)
	}
}
