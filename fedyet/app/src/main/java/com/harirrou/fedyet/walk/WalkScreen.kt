package com.harirrou.fedyet.walk

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.harirrou.fedyet.R
import com.harirrou.fedyet.engine.WalkCheck
import com.harirrou.fedyet.engine.WalkHour
import com.harirrou.fedyet.engine.WalkReason
import com.harirrou.fedyet.ui.WhenFormatter
import com.harirrou.fedyet.ui.components.GhostButton
import com.harirrou.fedyet.ui.components.GlassCard
import com.harirrou.fedyet.ui.components.Hint
import com.harirrou.fedyet.ui.components.ScreenScaffold
import com.harirrou.fedyet.ui.components.SectionTitle
import com.harirrou.fedyet.ui.theme.Bricolage
import com.harirrou.fedyet.ui.theme.Tokens
import java.time.Instant
import java.time.ZoneId

/** The whole walking day: the verdict, every number for right now, the paw test, and 24 hours ahead. */
@Composable
fun WalkScreen(state: WalkState, now: Instant, zone: ZoneId, viewModel: WalkViewModel, onBack: () -> Unit) {
    val context = LocalContext.current
    val formatter = remember(zone, now, context) { WhenFormatter(context, zone, now) }
    var typing by remember { mutableStateOf(false) }
    val askPlace = rememberPlacePicker(viewModel) { typing = true }
    val present = WalkCheck.current(state.hours, now)
    val title = state.place?.name?.takeIf { it.isNotBlank() } ?: stringResource(R.string.walk_title)

    ScreenScaffold(title = title, onBack = onBack) {
        if (present == null) {
            GlassCard {
                Text(
                    problemText(state.problem) ?: stringResource(if (state.loading) R.string.walk_loading else R.string.walk_no_forecast),
                    style = MaterialTheme.typography.bodyMedium,
                    color = Tokens.TextMuted,
                )
            }
        } else {
            GlassCard(glow = levelColor(present.level)) {
                Verdict(present, state.hours, now, formatter, big = true)
                val notes = present.reasons.drop(1).filter { it == WalkReason.DARK || it == WalkReason.HIGH_UV }
                notes.forEach { note ->
                    Spacer(Modifier.height(6.dp))
                    Text(
                        stringResource(if (note == WalkReason.DARK) R.string.walk_dark else R.string.walk_uv),
                        style = MaterialTheme.typography.bodySmall,
                        color = Tokens.TextMuted,
                    )
                }
            }

            SectionTitle(stringResource(R.string.walk_right_now))
            val weather = present.weather
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                StatTile(R.drawable.ic_thermo, stringResource(R.string.walk_stat_feels), Units.temperature(present.feelsLikeC))
                StatTile(R.drawable.ic_thermo, stringResource(R.string.walk_stat_air), Units.temperature(present.airC))
                StatTile(R.drawable.ic_paw, stringResource(R.string.walk_stat_pavement), Units.temperature(present.pavementC), pavementColor(present.pavementC))
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                StatTile(R.drawable.ic_sun, stringResource(R.string.walk_stat_uv), weather?.uvIndex?.let { uvText(it) } ?: "–")
                StatTile(R.drawable.ic_humidity, stringResource(R.string.walk_stat_humidity), weather?.humidity?.let(Units::percent) ?: "–")
                StatTile(R.drawable.ic_cloud, stringResource(R.string.walk_stat_cloud), Units.percent((weather?.cloud ?: 0.0) * 100))
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                StatTile(R.drawable.ic_rain, stringResource(R.string.walk_stat_rain_hour), rainText(weather?.rainMm ?: 0.0))
                StatTile(R.drawable.ic_wind, stringResource(R.string.walk_stat_wind), Units.wind(weather?.windMs ?: 0.0))
            }

            GlassCard {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(painterResource(R.drawable.ic_paw), contentDescription = null, tint = Tokens.Due, modifier = Modifier.size(22.dp))
                    Spacer(Modifier.width(10.dp))
                    Text(stringResource(R.string.walk_paw_test_title), style = MaterialTheme.typography.titleMedium, color = Tokens.Text)
                }
                Spacer(Modifier.height(6.dp))
                Text(stringResource(R.string.walk_paw_test_body), style = MaterialTheme.typography.bodyMedium, color = Tokens.TextMuted)
            }

            SectionTitle(stringResource(R.string.walk_next_24))
            GlassCard {
                HourHeader()
                state.hours.filter { !it.time.isBefore(present.time) }.take(24).forEachIndexed { index, hour ->
                    HorizontalDivider(color = Tokens.Hairline)
                    HourRow(hour, if (index == 0) stringResource(R.string.walk_strip_now) else formatter.time(hour.time))
                }
            }
        }

        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            GhostButton(stringResource(R.string.walk_type_town), { typing = true }, Modifier.weight(1f))
            GhostButton(stringResource(R.string.walk_use_location), askPlace, Modifier.weight(1f))
        }
        Hint(stringResource(R.string.walk_credit))
        Spacer(Modifier.height(8.dp))
    }

    if (typing) TownDialog(viewModel) { typing = false }
}

private fun uvText(uv: Double): String = "%.0f".format(uv)

@Composable
private fun HourHeader() {
    Row(Modifier.fillMaxWidth().heightIn(min = 30.dp), verticalAlignment = Alignment.CenterVertically) {
        Cell(stringResource(R.string.walk_col_time), 1.3f, Tokens.TextMuted, TextAlign.Start)
        Cell("", 1.7f, Tokens.TextMuted, TextAlign.Start)
        Cell(stringResource(R.string.walk_col_feels), 1f, Tokens.TextMuted)
        Cell(stringResource(R.string.walk_col_ground), 1f, Tokens.TextMuted)
        Cell(stringResource(R.string.walk_col_rain), 1.1f, Tokens.TextMuted)
    }
}

@Composable
private fun HourRow(hour: WalkHour, time: String) {
    Row(Modifier.fillMaxWidth().heightIn(min = 46.dp), verticalAlignment = Alignment.CenterVertically) {
        Cell(time, 1.3f, Tokens.Text, TextAlign.Start, bold = true)
        Row(Modifier.weight(1.7f), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(9.dp).background(levelColor(hour.level), CircleShape))
            Spacer(Modifier.width(6.dp))
            Text(
                levelText(hour.level),
                style = MaterialTheme.typography.labelMedium,
                color = levelColor(hour.level),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
        Cell(Units.temperature(hour.feelsLikeC), 1f, Tokens.Text)
        Cell(Units.temperature(hour.pavementC), 1f, pavementColor(hour.pavementC))
        val rain = hour.weather?.rainMm ?: 0.0
        Cell(if (rain < 0.05) "–" else Units.rain(rain), 1.1f, if (rain < 0.05) Tokens.TextMuted else Tokens.Text)
    }
}

@Composable
private fun androidx.compose.foundation.layout.RowScope.Cell(
    text: String,
    weight: Float,
    color: androidx.compose.ui.graphics.Color,
    align: TextAlign = TextAlign.End,
    bold: Boolean = false,
) {
    Text(
        text,
        modifier = Modifier.weight(weight),
        color = color,
        fontFamily = if (bold) Bricolage else null,
        fontWeight = if (bold) FontWeight.SemiBold else null,
        fontSize = 13.sp,
        textAlign = align,
        maxLines = 1,
    )
}
