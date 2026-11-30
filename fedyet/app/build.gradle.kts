import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
    id("org.jetbrains.kotlin.plugin.serialization")
}

// Sync turns on when the Firebase project's google-services.json is placed next to this file.
// Without it the app keeps everything on the phone, as before.
val hasFirebaseConfig = file("google-services.json").exists()
if (hasFirebaseConfig) apply(plugin = "com.google.gms.google-services")

// Ads are off for the first release: the ads SDK is not even in the app, so the Play listing can
// truthfully say "no ads, no advertising ID". To turn them on later: set this to "true" (or build
// with -Ppetwindow.ads=true), put your AdMob IDs in below and in AppConfig.kt, and update the privacy
// policy and the Play "Ads" and Data safety answers to match.
val adsEnabled = (project.findProperty("petwindow.ads") as String? ?: "false") == "true"

// For testing against the local Firebase emulators: gradlew assembleDebug -Pfedyet.emulator=10.0.2.2
val emulatorHost = (project.findProperty("fedyet.emulator") as String?).orEmpty()

android {
    namespace = "com.harirrou.fedyet"
    compileSdk = 36

    defaultConfig {
        // The Play Store ID. It can never change once the app is published.
        applicationId = "com.harirrou.petwindow"
        minSdk = 24
        targetSdk = 36
        versionCode = 11
        versionName = "1.0.1"

        buildConfigField("boolean", "HAS_FIREBASE_CONFIG", hasFirebaseConfig.toString())

        // AdMob app ID, used only when ads are on. This is Google's public TEST app ID.
        manifestPlaceholders["admobAppId"] = "ca-app-pub-3940256099942544~3347511713"
        buildConfigField("String", "FIREBASE_EMULATOR_HOST", "\"$emulatorHost\"")
    }

    // The upload key is never kept in the project: its path and passwords come from
    // ~/.gradle/gradle.properties (petwindow.keystore, .keystorePassword, .keyAlias, .keyPassword).
    val keystorePath = project.findProperty("petwindow.keystore") as String?
    signingConfigs {
        if (keystorePath != null) {
            create("upload") {
                storeFile = file(keystorePath)
                storePassword = project.findProperty("petwindow.keystorePassword") as String?
                keyAlias = project.findProperty("petwindow.keyAlias") as String?
                keyPassword = project.findProperty("petwindow.keyPassword") as String?
            }
        }
    }

    buildTypes {
        release {
            if (keystorePath != null) signingConfig = signingConfigs.getByName("upload")
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
        // java.time on Android 7.
        isCoreLibraryDesugaringEnabled = true
    }

    // Only for testing a release build against the local Firebase emulators: let it reach them.
    if (emulatorHost.isNotBlank()) {
        sourceSets["release"].manifest.srcFile("src/debug/AndroidManifest.xml")
        sourceSets["release"].res.srcDir("src/debug/res")
    }

    sourceSets["main"].java.srcDir(if (adsEnabled) "src/withAds/java" else "src/noAds/java")
    sourceSets["main"].manifest.srcFile(if (adsEnabled) "src/withAds/AndroidManifest.xml" else "src/main/AndroidManifest.xml")

    buildFeatures {
        compose = true
        buildConfig = true
    }
}

kotlin {
    compilerOptions {
        jvmTarget.set(JvmTarget.JVM_17)
    }
}

dependencies {
    implementation(project(":engine"))
    coreLibraryDesugaring("com.android.tools:desugar_jdk_libs:2.1.5")

    implementation(platform("androidx.compose:compose-bom:2026.03.01"))
    implementation("androidx.core:core-ktx:1.17.0")
    implementation("androidx.activity:activity-compose:1.12.4")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.10.0")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.10.0")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.material3:material3")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.10.2")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.10.0")
    implementation("androidx.glance:glance-appwidget:1.1.1")

    implementation(platform("com.google.firebase:firebase-bom:34.19.0"))
    implementation("com.google.firebase:firebase-firestore")
    // Google Play services still asks for fragment 1.1.0, which Play Console flags as outdated.
    implementation("androidx.fragment:fragment:1.9.1")
    implementation("com.google.firebase:firebase-auth")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-play-services:1.10.2")

    if (adsEnabled) {
        implementation("com.google.android.gms:play-services-ads:25.5.0")
        implementation("com.google.android.ump:user-messaging-platform:4.0.0")
    }
    debugImplementation("androidx.compose.ui:ui-tooling")

    testImplementation(kotlin("test-junit"))
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.jetbrains.kotlinx:kotlinx-coroutines-test:1.10.2")
}
