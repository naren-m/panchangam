package panchangam

// calendarSystemByRegion maps regions to their traditional calendar system.
//
// Source for the five states below: Sewell and Dikshit, The Indian Calendar (1896),
// on the amanta and purnimanta schemes: luni-solar months end at the new moon
// (Amanta) south of the Narmada and in Gujarat, and at the full moon (Purnimanta) in
// the north, including Bengal, whose civil calendar is solar.
var calendarSystemByRegion = map[string]string{
	"Tamil Nadu":     "Amanta",
	"Kerala":         "Amanta",
	"Gujarat":        "Amanta",
	"Karnataka":      "Amanta",
	"Andhra Pradesh": "Purnimanta",
	"Telangana":      "Purnimanta",
	"Maharashtra":    "Amanta",
	"Uttar Pradesh":  "Purnimanta",
	"Bihar":          "Purnimanta",
	"West Bengal":    "Purnimanta",
	"Bengal":         "Purnimanta",
	"Rajasthan":      "Purnimanta",
	"Madhya Pradesh": "Purnimanta",
	"Punjab":         "Purnimanta",
	"Odisha":         "Purnimanta",
	"Hyderabad":      "Purnimanta",
	"Chennai":        "Amanta",
	"Bangalore":      "Amanta",
	"Mumbai":         "Amanta", // in Maharashtra
	"Delhi":          "Purnimanta",
	"New York":       "Purnimanta",
	"Texas":          "Purnimanta",
	"New Jersey":     "Purnimanta",
	"California":     "Purnimanta",
}

func getCalendarSystemForRegion(region string) string {
	if system, exists := calendarSystemByRegion[region]; exists {
		return system
	}
	return "Purnimanta"
}

func moonRaasiName(longitude float64) string {
	names := []string{
		"Mesha", "Vrishabha", "Mithuna", "Karka", "Simha", "Kanya",
		"Tula", "Vrischika", "Dhanu", "Makara", "Kumbha", "Meena",
	}
	for longitude < 0 {
		longitude += 360
	}
	for longitude >= 360 {
		longitude -= 360
	}
	return names[int(longitude/30)%len(names)]
}
