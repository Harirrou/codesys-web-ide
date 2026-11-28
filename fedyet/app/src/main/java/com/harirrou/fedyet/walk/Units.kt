package com.harirrou.fedyet.walk

import java.util.Locale
import kotlin.math.roundToInt

/** Units the way people in each country read them. */
object Units {
    private val fahrenheit = setOf("US", "LR", "MM", "BS", "BZ", "KY", "PW")
    private val mph = setOf("US", "GB", "LR", "MM")
    private val inches = setOf("US", "LR", "MM")

    fun temperature(celsius: Double, locale: Locale = Locale.getDefault()): String =
        if (locale.country in fahrenheit) "${(celsius * 9 / 5 + 32).roundToInt()}°F" else "${celsius.roundToInt()}°C"

    fun wind(metresPerSecond: Double, locale: Locale = Locale.getDefault()): String =
        if (locale.country in mph) "${(metresPerSecond * 2.23694).roundToInt()} mph" else "${(metresPerSecond * 3.6).roundToInt()} km/h"

    fun rain(mm: Double, locale: Locale = Locale.getDefault()): String = when {
        mm < 0.05 -> if (locale.country in inches) "0 in" else "0 mm"
        locale.country in inches -> String.format(Locale.US, "%.2f in", mm / 25.4)
        mm < 10 -> String.format(Locale.US, "%.1f mm", mm)
        else -> "${mm.roundToInt()} mm"
    }

    fun percent(value: Double): String = "${value.roundToInt()}%"
}

/** Kept for existing callers. */
fun temperature(celsius: Double, locale: Locale = Locale.getDefault()): String = Units.temperature(celsius, locale)
