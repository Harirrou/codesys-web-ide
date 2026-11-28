package com.harirrou.fedyet.walk

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.harirrou.fedyet.R
import com.harirrou.fedyet.engine.WalkCheck
import com.harirrou.fedyet.engine.WalkHour
import com.harirrou.fedyet.engine.WalkLevel
import com.harirrou.fedyet.engine.WalkReason
import com.harirrou.fedyet.ui.WhenFormatter
import com.harirrou.fedyet.ui.components.GhostButton
import com.harirrou.fedyet.ui.components.GlassCard
import com.harirrou.fedyet.ui.components.PrimaryButton
import com.harirrou.fedyet.ui.components.TextEditDialog
import com.harirrou.fedyet.ui.components.glass
import com.harirrou.fedyet.ui.theme.Bricolage
import com.harirrou.fedyet.ui.theme.Tokens
import java.time.Instant

fun levelColor(level: WalkLevel): Color = when (level) {
    WalkLevel.GOOD -> Tokens.Mint
    WalkLevel.CARE -> Tokens.Due
    WalkLevel.AVOID -> Tokens.Alert
}

@Composable
fun levelText(level: WalkLevel): String = stringResource(
    when (level) {
        WalkLevel.GOOD -> R.string.walk_good
        WalkLevel.CARE -> R.string.walk_care
        WalkLevel.AVOID -> R.string.walk_avoid
    },
)

/** The colour pavement heat is shown in: fine, warm, or too hot for paws. */
fun pavementColor(celsius: Double): Color = when {
    celsius >= WalkCheck.PAVEMENT_AVOID_C -> Tokens.Alert
    celsius >= WalkCheck.PAVEMENT_CARE_C -> Tokens.Due
    else -> Tokens.Text
}

/**
 * "Is it OK to walk now?" on the board: the verdict in big words, the one reason that matters
 * most, four numbers, the next twelve hours, and when it gets better. Tapping opens the full day.
 */
@Composable
fun WalkCard(
    state: WalkState,
    now: Instant,
    formatter: WhenFormatter,
    viewModel: WalkViewModel,
    onOpen: () -> Unit,
) {
    var typing by remember { mutableStateOf(false) }
    val askPlace = rememberPlacePicker(viewModel) { typing = true }
    val present = WalkCheck.current(state.hours, now)

    GlassCard(glow = present?.let { levelColor(it.level) } ?: Tokens.Mint) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(38.dp).background(Color(0x12FFFFFF), CircleShape), contentAlignment = Alignment.Center) {
                Icon(painterResource(R.drawable.ic_paw), contentDescription = null, tint = Tokens.TextMuted, modifier = Modifier.size(21.dp))
            }
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(stringResource(R.string.walk_title), style = MaterialTheme.typography.bodySmall, color = Tokens.TextMuted)
                if (state.place != null && state.place.name.isNotBlank()) {
                    Text(state.place.name, style = MaterialTheme.typography.labelLarge, color = Tokens.Text, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
            if (present != null) {
                Text(
                    stringResource(R.string.walk_see_day),
                    style = MaterialTheme.typography.labelLarge,
                    color = Tokens.Mint,
                    modifier = Modifier.clickable(role = Role.Button, onClick = onOpen).padding(vertical = 12.dp, horizontal = 4.dp),
                )
            }
        }
        Spacer(Modifier.height(12.dp))

        when {
            state.place == null -> {
                Text(stringResource(R.string.walk_setup_title), style = MaterialTheme.typography.titleLarge, color = Tokens.Text)
                Spacer(Modifier.height(6.dp))
                Text(stringResource(R.string.walk_setup_body), style = MaterialTheme.typography.bodyMedium, color = Tokens.TextMuted)
                problemText(state.problem)?.let {
                    Spacer(Modifier.height(8.dp))
                    Text(it, style = MaterialTheme.typography.bodySmall, color = Tokens.Due)
                }
                Spacer(Modifier.height(14.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    GhostButton(stringResource(R.string.walk_type_town), { typing = true }, Modifier.weight(1f))
                    PrimaryButton(stringResource(R.string.walk_use_location), askPlace, Modifier.weight(1f))
                }
            }
            present == null && state.loading ->
                Text(stringResource(R.string.walk_loading), style = MaterialTheme.typography.bodyMedium, color = Tokens.TextMuted)
            present == null -> {
                Text(
                    problemText(state.problem) ?: stringResource(R.string.walk_no_forecast),
                    style = MaterialTheme.typography.bodyMedium,
                    color = Tokens.Due,
                )
                Spacer(Modifier.height(12.dp))
                GhostButton(stringResource(R.string.walk_retry), viewModel::refresh)
            }
            else -> Column(Modifier.clickable(role = Role.Button, onClick = onOpen)) {
                Verdict(present, state.hours, now, formatter)
                Spacer(Modifier.height(14.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    StatTile(R.drawable.ic_thermo, stringResource(R.string.walk_stat_feels), Units.temperature(present.feelsLikeC), compact = true)
                    StatTile(R.drawable.ic_paw, stringResource(R.string.walk_stat_pavement), Units.temperature(present.pavementC), pavementColor(present.pavementC), compact = true)
                    StatTile(R.drawable.ic_rain, stringResource(R.string.walk_stat_rain), rainText(present.weather?.rainMm ?: 0.0), compact = true)
                    StatTile(R.drawable.ic_wind, stringResource(R.string.walk_stat_wind), Units.wind(present.weather?.windMs ?: 0.0), compact = true)
                }
                Spacer(Modifier.height(16.dp))
                HourStrip(state.hours.filter { !it.time.isBefore(present.time) }.take(12), formatter)
            }
        }
    }

    if (typing) TownDialog(viewModel) { typing = false }
}

/** Asks for rough location, or falls back to typing a town. */
@Composable
fun rememberPlacePicker(viewModel: WalkViewModel, onTypeInstead: () -> Unit): () -> Unit {
    val context = LocalContext.current
    val askLocation = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) viewModel.usePhoneLocation(context) else onTypeInstead()
    }
    return {
        if (Places.hasLocationPermission(context)) {
            viewModel.usePhoneLocation(context)
        } else {
            askLocation.launch(android.Manifest.permission.ACCESS_COARSE_LOCATION)
        }
    }
}

@Composable
fun TownDialog(viewModel: WalkViewModel, onDone: () -> Unit) {
    val context = LocalContext.current
    TextEditDialog(
        title = stringResource(R.string.walk_type_town),
        label = stringResource(R.string.walk_town_label),
        initial = "",
        onSave = {
            onDone()
            viewModel.useTown(context, it)
        },
        onDismiss = onDone,
    )
}

@Composable
fun problemText(problem: WalkProblem?): String? = when (problem) {
    WalkProblem.NO_FORECAST -> stringResource(R.string.walk_no_forecast)
    WalkProblem.PLACE_NOT_FOUND -> stringResource(R.string.walk_place_not_found)
    WalkProblem.LOCATION_UNAVAILABLE -> stringResource(R.string.walk_location_unavailable)
    null -> null
}

/** The verdict, its main reason, and when it gets better (or the best time, when it is already good). */
@Composable
fun Verdict(present: WalkHour, hours: List<WalkHour>, now: Instant, formatter: WhenFormatter, big: Boolean = false) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(if (big) 14.dp else 12.dp).background(levelColor(present.level), CircleShape))
        Spacer(Modifier.width(10.dp))
        Text(
            text = levelText(present.level),
            color = levelColor(present.level),
            fontFamily = Bricolage,
            fontWeight = FontWeight.Bold,
            fontSize = if (big) 38.sp else 30.sp,
            lineHeight = if (big) 42.sp else 34.sp,
        )
    }
    Spacer(Modifier.height(4.dp))
    Text(reasonText(present), style = MaterialTheme.typography.bodyLarge, color = Tokens.Text)

    val window = if (present.level != WalkLevel.GOOD) WalkCheck.nextGoodWindow(hours, now) else null
    val best = if (present.level == WalkLevel.GOOD) WalkCheck.bestHour(hours, now) else null
    val line = when {
        window != null -> stringResource(R.string.walk_window, formatter.moment(window.start), formatter.moment(window.end))
        present.level != WalkLevel.GOOD -> stringResource(R.string.walk_no_window)
        best != null && best.time.isAfter(now.plusSeconds(3600)) -> stringResource(R.string.walk_best, formatter.moment(best.time))
        else -> null
    }
    if (line != null) {
        Spacer(Modifier.height(6.dp))
        Text(line, style = MaterialTheme.typography.labelLarge, color = if (window != null || best != null) Tokens.Mint else Tokens.TextMuted)
    }
}

/** A small glass tile with an icon, a value and what it is. */
@Composable
fun RowScope.StatTile(icon: Int, label: String, value: String, valueColor: Color = Tokens.Text, compact: Boolean = false) {
    Column(
        modifier = Modifier
            .weight(1f)
            .glass(RoundedCornerShape(16.dp))
            .padding(horizontal = if (compact) 8.dp else 12.dp, vertical = 10.dp),
        horizontalAlignment = if (compact) Alignment.CenterHorizontally else Alignment.Start,
    ) {
        Icon(painterResource(icon), contentDescription = null, tint = Tokens.TextMuted, modifier = Modifier.size(18.dp))
        Spacer(Modifier.height(6.dp))
        Text(
            value,
            color = valueColor,
            fontFamily = Bricolage,
            fontWeight = FontWeight.Bold,
            fontSize = if (compact) 16.sp else 20.sp,
            maxLines = 1,
        )
        Text(label, style = MaterialTheme.typography.labelMedium, color = Tokens.TextMuted, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

/** One column per hour: the feels-like temperature and a bar in the verdict's colour; times below, every third hour. */
@Composable
fun HourStrip(hours: List<WalkHour>, formatter: WhenFormatter) {
    if (hours.size < 2) return
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(3.dp)) {
        hours.forEachIndexed { index, hour ->
            Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                Text(
                    Units.temperature(hour.feelsLikeC).dropLast(1),
                    style = MaterialTheme.typography.labelMedium,
                    color = if (index == 0) Tokens.Text else Tokens.TextMuted,
                    maxLines = 1,
                )
                Spacer(Modifier.height(4.dp))
                Box(
                    Modifier
                        .fillMaxWidth()
                        .height(if (index == 0) 10.dp else 8.dp)
                        .background(levelColor(hour.level).copy(alpha = if (index == 0) 1f else 0.8f), RoundedCornerShape(4.dp)),
                )
            }
        }
    }
    Spacer(Modifier.height(4.dp))
    // Each label spans three hours, so "Now" and "12am" have room.
    Row(Modifier.fillMaxWidth()) {
        hours.indices.step(3).forEach { start ->
            val span = minOf(3, hours.size - start)
            Text(
                if (start == 0) stringResource(R.string.walk_strip_now) else formatter.hour(hours[start].time),
                style = MaterialTheme.typography.labelMedium,
                color = Tokens.TextMuted,
                maxLines = 1,
                modifier = Modifier.weight(span.toFloat()),
            )
        }
    }
}

/** Rain for a tile: "Dry" rather than "0 mm". */
@Composable
fun rainText(mm: Double): String = if (mm < 0.05) stringResource(R.string.walk_dry) else Units.rain(mm)

/** The single most important thing to say about an hour. */
@Composable
fun reasonText(hour: WalkHour): String {
    val avoid = hour.level == WalkLevel.AVOID
    return when (hour.reasons.firstOrNull()) {
        WalkReason.HOT_PAVEMENT -> stringResource(
            if (avoid) R.string.walk_hot_pavement_avoid else R.string.walk_hot_pavement_care,
            Units.temperature(hour.pavementC),
        )
        WalkReason.HEAT -> stringResource(if (avoid) R.string.walk_heat_avoid else R.string.walk_heat_care, Units.temperature(hour.feelsLikeC))
        WalkReason.FREEZING -> stringResource(R.string.walk_freezing, Units.temperature(hour.feelsLikeC))
        WalkReason.COLD -> stringResource(R.string.walk_cold, Units.temperature(hour.feelsLikeC))
        WalkReason.THUNDER -> stringResource(R.string.walk_thunder)
        WalkReason.HEAVY_RAIN -> stringResource(R.string.walk_heavy_rain)
        WalkReason.RAIN -> stringResource(R.string.walk_rain)
        WalkReason.WIND -> stringResource(if (avoid) R.string.walk_wind_avoid else R.string.walk_wind_care)
        WalkReason.DARK -> stringResource(R.string.walk_dark)
        WalkReason.HIGH_UV -> stringResource(R.string.walk_uv)
        null -> stringResource(R.string.walk_line_good, Units.temperature(hour.feelsLikeC), Units.temperature(hour.pavementC))
    }
}
