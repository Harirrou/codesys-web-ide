package com.harirrou.fedyet

/**
 * The ONE place for IDs, URLs and contact details.
 * Nothing here is secret.
 */
object AppConfig {
    /** Where people (and MET Norway) can reach the developer: the privacy page, which has the contact email. */
    const val CONTACT_URL = "https://harirrou.github.io/pet-window-privacy/"

    /**
     * Hourly forecast for the walk check, in MET Norway "Locationforecast 2.0 complete" format
     * (it adds "feels like", UV and humidity to the compact one).
     * Before release, point this at your own Cloudflare proxy (the one Kite Window uses) so
     * phones do not call MET Norway directly.
     */
    const val WEATHER_URL = "https://api.met.no/weatherapi/locationforecast/2.0/complete"

    /** MET Norway refuses requests that do not say who is asking; a website is an accepted contact. */
    const val WEATHER_USER_AGENT = "PetWindow/1.0 (Android; +$CONTACT_URL)"

    /**
     * Only read when the app is built with ads (petwindow.ads=true in app/build.gradle.kts).
     * Without that, the ads code and SDK are not in the app at all.
     */
    const val ADS_ENABLED = true

    /**
     * AdMob banner unit. This is Google's public TEST unit: it always shows a "Test Ad" and earns
     * nothing. Replace it with your own before release, together with ADMOB_APP_ID in
     * app/build.gradle.kts (the app ID has to live there because Android reads it from the manifest).
     */
    const val ADMOB_BANNER_ID = "ca-app-pub-3940256099942544/9214589741"
}
