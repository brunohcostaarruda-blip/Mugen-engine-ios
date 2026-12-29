# Native iOS experimental host

The current iOS target is a SwiftUI application that opens the compiled web game from the app bundle in a WKWebView.

## What the IPA contains
- Native iOS executable and app metadata.
- The Vite production output copied into `FightingEngine.app/dist/`, including the compiled JavaScript runtime, CSS and HTML entry point.
- The ZIP import controls, character library UI, 2D prototype arena, parser adapters and supported combat simulation features that are included in the web build.

The GitHub Actions workflow verifies that the app bundle and its referenced JavaScript/CSS assets are present before creating the IPA. The IPA is compressed, so its download size is substantially smaller than the expanded app payload. A small compressed IPA does not by itself mean that the JavaScript runtime is missing.

## Current import behavior
- Character and stage ZIP files are selected through HTML file inputs inside WKWebView.
- Character archives are parsed by the TypeScript runtime and saved to the WebView's IndexedDB library.
- The native `ZipSafetyValidator.swift` source has unit tests, but it is not currently connected to the web import flow.
- KFM is not preloaded; the user must import `kfm.zip`.
- The current app does not yet use the C++ `engine-core` scaffold for combat.

## Build
The workflow `.github/workflows/ios-ipa.yml` builds an unsigned device archive on macOS, copies the web output into the app bundle, verifies the executable, `Info.plist`, HTML entry point and compiled JS/CSS assets, then uploads `FightingEngine-Experimental-IPA`.

The IPA is unsigned and must be signed with a valid iOS signing identity before installation on a physical iPhone.
