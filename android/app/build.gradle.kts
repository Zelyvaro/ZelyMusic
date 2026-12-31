import java.util.Properties

plugins {
    id("com.android.application")
}

// Version unique, écrite par scripts/construire.py
val versionAppli = project.property("zelymusic.version") as String
val morceaux = versionAppli.split('.').map { it.toInt() }

// Clé de signature hors du dépôt : ../signing/android.properties
val cle = Properties().apply {
    val f = rootProject.file("../signing/android.properties")
    if (f.exists()) f.inputStream().use { load(it) }
}

android {
    namespace = "com.zelyvaro.zelymusic"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.primesyntax.zelymusic"
        minSdk = 26
        targetSdk = 36
        versionCode = morceaux[0] * 10_000 + morceaux[1] * 100 + morceaux[2]
        versionName = versionAppli
    }

    signingConfigs {
        if (cle.containsKey("storeFile")) create("release") {
            storeFile = rootProject.file("../signing/${cle.getProperty("storeFile")}")
            storePassword = cle.getProperty("password")
            keyAlias = cle.getProperty("alias")
            keyPassword = cle.getProperty("password")
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.findByName("release")
        }
        // Essais : à côté de la vraie appli, avec un site local
        debug {
            applicationIdSuffix = ".essai"
            signingConfig = signingConfigs.findByName("release") ?: signingConfigs.getByName("debug")
        }
    }

    sourceSets.getByName("main").assets.srcDir("../../commun")
    buildFeatures { buildConfig = true }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    lint {
        abortOnError = false
        checkReleaseBuilds = false
    }
}
