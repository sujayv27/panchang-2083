# विश्वसागर हिन्दू पंचांग — विक्रम संवत 2083 (Web PWA + Native Android App)

Single-page **Vishwasagar Hindu Panchang** app built from `CAL 2083 PDF.pdf` covering **Vikram Samvat 2083** (`19 Mar 2026 – 6 Apr 2027`), preserving all 26 exact PDF calendar pages (`1600×900`) plus cover page, bilingual search, fullscreen zoom, and `.ics` calendar export.

## 1. Run as Web App / PWA (Zero-Build)

```bash
python3 -m http.server 8080 --bind 0.0.0.0
```

- **Mac**: Open `http://localhost:8080`
- **Android Chrome (same Wi-Fi)**: Open `http://<your-mac-ip>:8080`

## 2. Build the Native Android APK (`android/`)

The `android/` folder contains a standalone Kotlin Android project (`com.vishwasagar.panchang2083`) bundling all 26 PDF pages and Panchang data **100% offline** via `WebViewAssetLoader`, with native Google Calendar `.ics` sharing (`FileProvider`) and Android Back-button handling.

- **Option A — Android Studio**:
  1. Open `/Users/sujayvishwakarma/Documents/Workspace/calendar/android` in **Android Studio**.
  2. Wait for Gradle Sync (`gradle 8.9`), then click **Build → Build App Bundle(s) / APK(s) → Build APK(s)**.
- **Option B — Zero Local Setup (GitHub Actions)**:
  1. Push this repo to GitHub (`main` / `master`).
  2. The workflow `.github/workflows/android-apk.yml` builds `VishwasagarPanchang2083-debug-apk` (`app-debug.apk`) automatically.

If you edit the web files or JSON, run `python3 scripts/sync_android_assets.py` to refresh `android/app/src/main/assets/www/`.
