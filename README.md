# Toolz

**A practical collection of free online tools for everyday digital work.**

[![Website](https://img.shields.io/badge/Website-toolz.run.place-f59e0b?style=for-the-badge)](https://toolz.run.place/)
[![Repository](https://img.shields.io/badge/GitHub-BlazeVaultOfficial%2Ftoolz-181717?style=for-the-badge&logo=github)](https://github.com/BlazeVaultOfficial/toolz)
[![Platform](https://img.shields.io/badge/Platform-Web%20%7C%20Android-a855f7?style=for-the-badge)](https://toolz.run.place/)

Toolz brings useful browser-based utilities together in one place. The project focuses on clear workflows, a responsive interface, practical everyday features, and a growing collection of tools for documents, images, media, privacy, links, networking, and developer tasks.

- **Live website:** https://toolz.run.place/
- **Source repository:** https://github.com/BlazeVaultOfficial/toolz
- **Android application:** experimental hybrid Android project in the `android/` directory

---

## Contents

- [Project goals](#project-goals)
- [Features and tool directory](#features-and-tool-directory)
- [Technology](#technology)
- [Architecture](#architecture)
- [Repository structure](#repository-structure)
- [Run locally](#run-locally)
- [Android project](#android-project)
- [Deployment and maintenance](#deployment-and-maintenance)
- [Privacy and security](#privacy-and-security)
- [Contributing](#contributing)
- [Roadmap](#roadmap)
- [Credits](#credits)
- [License](#license)

## Project goals

Toolz is designed around a few principles:

1. **Useful by default:** each tool should solve a clearly defined task.
2. **Low friction:** visitors can use the public website without creating a Toolz account.
3. **Privacy awareness:** processing behaviour should be clear, and local browser processing should be used where appropriate.
4. **Responsive access:** the interface should work across desktop and mobile screens.
5. **Maintainable systems:** pages, backend services, data, and integrations should have clear responsibilities.
6. **Continuous improvement:** tools and supporting infrastructure can evolve without unnecessarily disrupting existing URLs or website features.

## Features and tool directory

The website currently presents tools and utilities across these areas. Availability and individual capabilities can change as the project develops; use the live website for the current version.

### Documents and images

- **PDF Merger Pro** — combine PDF documents.
- **Image Compressor** — reduce image file size.
- **Image to Text (OCR)** — extract text from supported images.
- **Image Privacy Scanner** — inspect supported image metadata and remove supported private metadata.
- **Image to PDF** — convert supported images into a PDF.

### Media

- **MP4 to MP3 Converter** — extract audio from supported video files.
- **Global TV** — browse public live-TV stream listings.
- **Global Radio** — access online radio station listings.
- **YouTube Downloader** — a media utility for content and formats that are supported and permitted.

### Utilities and developer tools

- **QR Code Generator** — create QR codes from supported input.
- **URL Encoder & Decoder** — encode and decode URL text.
- **URL Shortener** — create shareable short links, with optional password protection where configured.
- **JSON Master** — format, validate, and minify JSON.
- **Internet Speed Test** — measure connection performance.
- **IP Checker** — view IP and network information.
- **Country Analytics** — explore country-related information.
- **Global ID Checker / NIC Checker** — inspect supported identity-number formats and related date details.
- **Website Metadata Analyzer** — inspect metadata exposed by a website.
- **LinkShield Pro** — informational URL and domain-signal checks.

The homepage also supports a searchable, category-filtered tool directory. Custom tools can be loaded from the Toolz CMS API.

## Technology

The repository contains a lightweight web project and an Android application foundation.

| Area | Technologies and components |
| --- | --- |
| Website UI | HTML5, CSS3, JavaScript |
| Web styling | Responsive CSS, custom design tokens, Inter/system font stack |
| Android | Kotlin, Jetpack Compose, Material 3, Android WebView |
| Android build | Gradle Kotlin DSL, JDK 17, Android Gradle tooling |
| Backend integration | Cloudflare Worker API |
| Data layer | Cloudflare D1 databases used by the connected CMS services |
| Source control | Git and GitHub |
| CI | GitHub Actions workflow for Android debug builds |
| Domain | `toolz.run.place` |

Individual tools may use additional browser libraries, external APIs, or service providers. Check the relevant tool page and source before assuming a dependency or processing model.

## Architecture

At a high level, Toolz is organised into the following parts:

```text
                         ┌──────────────────────────┐
                         │       Visitors           │
                         │ Desktop / Mobile Browser │
                         └────────────┬─────────────┘
                                      │ HTTPS
                                      ▼
                         ┌──────────────────────────┐
                         │    Toolz Website         │
                         │ HTML / CSS / JavaScript  │
                         │ toolz.run.place          │
                         └────────────┬─────────────┘
                                      │
                   ┌──────────────────┴──────────────────┐
                   │                                     │
                   ▼                                     ▼
       ┌────────────────────────┐            ┌──────────────────────┐
       │ Individual Tool Pages  │            │ Toolz CMS API        │
       │ Browser / API features │            │ Cloudflare Worker    │
       └────────────────────────┘            └──────────┬───────────┘
                                                       │
                                                       ▼
                                            ┌──────────────────────┐
                                            │ Cloudflare D1        │
                                            │ CMS data             │
                                            └──────────────────────┘

       ┌────────────────────────┐
       │ Toolz Android          │
       │ Kotlin + Compose       │
       │ WebView tool access    │
       └───────────┬────────────┘
                   │ HTTPS
                   └──────────────► Toolz Website
```

### Website

The website is a static, page-oriented web application. The root `index.html` provides the main directory, search, category filters, navigation, and project information. Individual tools live on their own routes or pages.

The homepage requests custom tool entries from the public CMS endpoint:

`https://toolz-admin-api.lakninduk.workers.dev/api/tools`

The public website should never contain administrative credentials or privileged API tokens.

### CMS and backend services

The connected CMS uses a Cloudflare Worker API and Cloudflare D1 databases. The Worker is deployed and managed separately from the static website source in this repository. Its private configuration, secrets, and database credentials must remain in the relevant Cloudflare environment.

Do not assume that every tool uses the CMS or that every tool sends files to a server. Processing varies by feature.

### Android

The `android/` directory contains a Kotlin and Jetpack Compose application foundation. It provides a native dashboard and opens existing Toolz HTTPS pages in a WebView. It is a separate application layer; the website remains at the repository root.

## Repository structure

A simplified view of the important project paths:

```text
.
├── index.html
├── CNAME
├── sitemap.xml
├── android/
│   ├── app/
│   │   └── src/main/
│   ├── build.gradle.kts
│   ├── settings.gradle.kts
│   └── gradle.properties
├── android-docs/
│   ├── README.md
│   └── INTEGRATION_NOTES.md
└── .github/
    └── workflows/
        └── android-build.yml
```

The repository contains additional tool pages, assets, stylesheets, scripts, guides, and website configuration files. The listing above highlights key entry points rather than every file.

## Run locally

The website is made of static files and can be previewed with a local HTTP server.

### Requirements

- Git
- Python 3, or another static HTTP server

### Clone the repository

```bash
git clone https://github.com/BlazeVaultOfficial/toolz.git
cd toolz
```

### Start a local preview

Using Python:

```bash
python -m http.server 8000
```

Then open:

`http://localhost:8000/`

Some features depend on the live CMS endpoint, external APIs, HTTPS, or configured service credentials. Those features may not behave exactly as they do on the deployed website when accessed through localhost.

## Android project

The Android project is an early hybrid application foundation, not a statement that every website feature is fully native or release-ready.

### Current foundation

- Kotlin and Jetpack Compose dashboard.
- Tool search and category filtering.
- Favorites stored in local app preferences.
- Existing Toolz pages opened through an HTTPS WebView.
- Native navigation and back handling.
- Dark interface based on the Toolz visual identity.

### Build a debug APK

Requirements:

- JDK 17
- Gradle 8.13
- Android SDK suitable for the configured compile SDK

From the repository root:

```bash
gradle -p android :app:assembleDebug
```

Expected output:

`android/app/build/outputs/apk/debug/app-debug.apk`

The GitHub Actions workflow at `.github/workflows/android-build.yml` can also build a debug APK when Android project files change or when manually triggered. The generated APK is uploaded as the `Toolz-Android-APK` workflow artifact.

### Android work still to verify

Before treating the Android app as production-ready, test the build and all important workflows on supported physical devices. In particular, verify file selection and uploads, downloads, WebView behaviour, back navigation, accessibility, and tool-specific flows. Release signing and store publication are not configured in this repository.

See [Android integration notes](android-docs/INTEGRATION_NOTES.md) and [Android project notes](android-docs/README.md).

## Deployment and maintenance

The repository includes a `CNAME` file for the custom domain:

`toolz.run.place`

The website is maintained as a static project in this repository. Preserve existing routes and configuration when making changes.

### Safe update checklist

1. Pull the latest repository state before editing.
2. Make focused changes and avoid unrelated file rewrites.
3. Test affected pages on mobile and desktop.
4. Check browser console and network errors.
5. Verify internal links, tool routes, metadata, and responsive layout.
6. Update `sitemap.xml` when public indexable routes are added, removed, or materially changed.
7. Keep secrets and private configuration outside the repository.
8. Review the diff before committing or merging.

Changes to the Cloudflare Worker or D1 databases should be handled in their own deployment and migration workflow. Do not treat a static website commit as a deployment of the CMS backend.

## Privacy and security

Toolz includes utilities that may handle documents, images, URLs, or other user-provided input. Processing behaviour differs by tool.

- Read the relevant tool's instructions before submitting sensitive information.
- Do not claim that all tools process data locally unless that has been verified for each tool.
- Do not commit API tokens, passwords, private keys, database credentials, personal data, or production secrets.
- Keep Cloudflare secrets in Cloudflare's secret configuration, not in source files.
- Validate and constrain untrusted input in backend services.
- Use HTTPS for public services.
- Treat URL and domain analysis as informational signals, not a guarantee that a website is safe or malicious.
- Only download or process media when you have the necessary rights and permission and the source service permits it.

If you discover a security issue, avoid publishing exploit details or private data in a public issue. Contact the project maintainer privately through an appropriate channel.

## Contributing

Suggestions, bug reports, and focused improvements are welcome.

When proposing a change:

1. Describe the problem and expected behaviour.
2. Identify the affected page, tool, or service.
3. Keep the change scoped to the issue.
4. Include clear testing steps and screenshots when useful.
5. Note any new third-party dependency, permission, API, or privacy impact.
6. Never include credentials or real user data in commits or issue reports.

For substantial changes, open an issue or discussion before restructuring shared architecture.

## Roadmap

The project is evolving. Areas of ongoing and potential improvement include:

- Expanding and refining the online tool directory.
- Improving tool discovery, documentation, and accessibility.
- Continuing CMS and backend integration.
- Strengthening validation, reliability, and observability.
- Improving the Android application and completing device-level testing.
- Adding more AI-assisted and developer-focused utilities where they provide clear value.

Roadmap items are intentions, not promises of release dates or completed functionality.

## Credits

**Toolz** is developed and maintained by **Prabhasha Laknindu**.

Built in Sri Lanka for people who need practical digital tools.

- Website: https://toolz.run.place/
- GitHub: https://github.com/BlazeVaultOfficial/toolz

## License

No `LICENSE` file is currently included in this repository. Until a license is added, do not assume that the source code is available for unrestricted reuse, redistribution, or modification. Contact the maintainer for permission.
