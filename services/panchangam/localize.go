package panchangam

import (
	"strings"

	"github.com/naren-m/panchangam/astronomy"
)

// sourcedName is a limb name in a local language and where its spelling was
// checked: a published source, or a person who reads the language.
type sourcedName struct{ name, source string }

// languageNames holds one language's tithi, nakshatra, yoga and karana lists,
// keyed by the English name the calculation uses (see standardNames).
type languageNames map[astronomy.LimbKind]map[string]sourcedName

// limbNameTables is keyed by language code, such as "ta". It is empty because
// no list has a source yet, so every request gets English names.
var limbNameTables = map[string]languageNames{}

// standardNames returns every English name each limb can take.
func standardNames() map[astronomy.LimbKind][]string {
	out := map[astronomy.LimbKind][]string{}
	for _, name := range astronomy.TithiNames {
		out[astronomy.LimbTithi] = append(out[astronomy.LimbTithi], name)
	}
	for _, v := range astronomy.NakshatraData {
		out[astronomy.LimbNakshatra] = append(out[astronomy.LimbNakshatra], v.Name)
	}
	for _, v := range astronomy.YogaData {
		out[astronomy.LimbYoga] = append(out[astronomy.LimbYoga], v.Name)
	}
	for _, v := range astronomy.KaranaData {
		out[astronomy.LimbKarana] = append(out[astronomy.LimbKarana], v.Name)
	}
	return out
}

// complete reports whether all four lists have every name, each with a source.
func (n languageNames) complete() bool {
	for kind, names := range standardNames() {
		for _, english := range names {
			if entry := n[kind][english]; entry.name == "" || entry.source == "" {
				return false
			}
		}
	}
	return true
}

// offeredNames returns the lists for the locale's language ("ta_IN" is "ta"),
// or nil when that language is not offered.
func offeredNames(tables map[string]languageNames, locale string) languageNames {
	language, _, _ := strings.Cut(strings.ReplaceAll(locale, "-", "_"), "_")
	if names := tables[language]; names.complete() {
		return names
	}
	return nil
}

// localName returns the limb's local name, or english when names has no entry.
func (n languageNames) localName(kind astronomy.LimbKind, number int, english string) string {
	key := english
	// A tithi's english can be a traditional spelling; the lists use the standard one.
	if kind == astronomy.LimbTithi {
		key = astronomy.TithiNames[number]
	}
	if local := n[kind][key].name; local != "" {
		return local
	}
	return english
}

// localizeElements returns a copy of elements with the four limb names localized.
func localizeElements(elements *panchangamElements, names languageNames) *panchangamElements {
	tithi, nakshatra, yoga, karana := *elements.tithi, *elements.nakshatra, *elements.yoga, *elements.karana
	tithi.TraditionalName = names.localName(astronomy.LimbTithi, tithi.Number, tithi.TraditionalName)
	nakshatra.Name = names.localName(astronomy.LimbNakshatra, nakshatra.Number, nakshatra.Name)
	yoga.Name = names.localName(astronomy.LimbYoga, yoga.Number, yoga.Name)
	karana.Name = names.localName(astronomy.LimbKarana, karana.Number, karana.Name)

	out := *elements
	out.tithi, out.nakshatra, out.yoga, out.karana = &tithi, &nakshatra, &yoga, &karana
	return &out
}

// localizeIntervals localizes the interval names in place.
func localizeIntervals(intervals []astronomy.LimbInterval, names languageNames) []astronomy.LimbInterval {
	for i := range intervals {
		intervals[i].Name = names.localName(intervals[i].Kind, intervals[i].Number, intervals[i].Name)
	}
	return intervals
}
