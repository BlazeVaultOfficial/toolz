# Toolz Android

Hybrid Android starter for Toolz.

- Native Kotlin + Jetpack Compose dashboard and navigation.
- Existing Toolz web tools open inside a constrained HTTPS WebView.
- Package: `place.run.toolz`
- Min SDK 26; target SDK 36; Java 17.

## Build

From the repository root:

```bash
gradle -p android :app:assembleDebug
```

The debug APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`.

This is a starter integration. Verify every tool route and test file selection, downloads, back navigation, and all web tool workflows on physical devices before release. Release signing and Play Console setup are not configured.
