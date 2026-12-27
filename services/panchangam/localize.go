package panchangam

import (
	"context"

	"github.com/naren-m/panchangam/api"
	"github.com/naren-m/panchangam/api/implementations"
	"github.com/naren-m/panchangam/astronomy"
)

var nameLocalizer = newNameLocalizer()

func newNameLocalizer() *implementations.MultiLanguageLocalizationPlugin {
	p := implementations.NewMultiLanguageLocalizationPlugin()
	// Initialize only stores the config and cannot fail.
	_ = p.Initialize(context.Background(), nil)
	return p
}

// localName returns the limb's name in the locale's language, or english when
// the locale is empty, is "en", or has no entry for this name.
func localName(kind astronomy.LimbKind, number int, english, locale string) string {
	var local string
	// The plugin fails only when it is not initialized, which cannot happen here.
	switch kind {
	case astronomy.LimbTithi:
		// english can be a traditional spelling; the plugin is keyed by the standard one.
		v := api.Tithi{Name: astronomy.TithiNames[number]}
		_ = nameLocalizer.LocalizeTithi(&v, locale, api.RegionGlobal)
		local = v.NameLocal
	case astronomy.LimbNakshatra:
		v := api.Nakshatra{Name: english}
		_ = nameLocalizer.LocalizeNakshatra(&v, locale, api.RegionGlobal)
		local = v.NameLocal
	case astronomy.LimbYoga:
		v := api.Yoga{Name: english}
		_ = nameLocalizer.LocalizeYoga(&v, locale, api.RegionGlobal)
		local = v.NameLocal
	case astronomy.LimbKarana:
		v := api.Karana{Name: english}
		_ = nameLocalizer.LocalizeKarana(&v, locale, api.RegionGlobal)
		local = v.NameLocal
	}
	if local == "" {
		return english
	}
	return local
}

// localizeElements returns a copy of elements with the four limb names localized.
func localizeElements(elements *panchangamElements, locale string) *panchangamElements {
	tithi, nakshatra, yoga, karana := *elements.tithi, *elements.nakshatra, *elements.yoga, *elements.karana
	tithi.TraditionalName = localName(astronomy.LimbTithi, tithi.Number, tithi.TraditionalName, locale)
	nakshatra.Name = localName(astronomy.LimbNakshatra, nakshatra.Number, nakshatra.Name, locale)
	yoga.Name = localName(astronomy.LimbYoga, yoga.Number, yoga.Name, locale)
	karana.Name = localName(astronomy.LimbKarana, karana.Number, karana.Name, locale)

	out := *elements
	out.tithi, out.nakshatra, out.yoga, out.karana = &tithi, &nakshatra, &yoga, &karana
	return &out
}

// localizeIntervals localizes the interval names in place.
func localizeIntervals(intervals []astronomy.LimbInterval, locale string) []astronomy.LimbInterval {
	for i := range intervals {
		intervals[i].Name = localName(intervals[i].Kind, intervals[i].Number, intervals[i].Name, locale)
	}
	return intervals
}
