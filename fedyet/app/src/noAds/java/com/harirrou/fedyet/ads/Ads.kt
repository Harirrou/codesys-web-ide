package com.harirrou.fedyet.ads

import android.app.Activity
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow

/**
 * The build without ads. Same API as src/withAds, but nothing is loaded, no consent form is
 * shown, and the ads SDK is not in the app at all, so it collects no advertising ID.
 * Switch with -Ppetwindow.ads=true (see app/build.gradle.kts).
 */
object Ads {
    val ready: StateFlow<Boolean> = MutableStateFlow(false)
    val privacyOptionsRequired: StateFlow<Boolean> = MutableStateFlow(false)

    @Suppress("UNUSED_PARAMETER")
    fun gatherConsent(activity: Activity) = Unit

    @Suppress("UNUSED_PARAMETER")
    fun showPrivacyOptions(activity: Activity) = Unit
}

@Suppress("UNUSED_PARAMETER")
@Composable
fun BannerAd(modifier: Modifier = Modifier) = Unit
