# Native iOS shell

The iPhone app will be a native SwiftUI shell around the portable C++ engine core.
The shell owns document picking, security-scoped file access, library persistence,
touch controls, lifecycle and Metal presentation. The core owns deterministic
simulation and format-independent combat data.

A XcodeGen project specification and unsigned IPA workflow are present. The current shell is not a signed installable app and does not yet load the combat runtime.

## Current import slice
- The SwiftUI screen presents a ZIP document picker.
- Selected archives are structurally validated before being copied into the app's Documents/Characters directory with collision-safe filenames.
- The native validator inspects the ZIP central directory and rejects unsafe paths, duplicate case-insensitive names, ZIP64/multi-volume archives, more than 50,000 entries, entries over 512 MiB and expanded totals over 2 GiB.
- The Info.plist template enables File Sharing and opening Documents in place, so the folder can be exposed in the iOS Files app when this plist is assigned to an Xcode target.
- This currently stores validated ZIP files; it does not yet extract or load them into the native engine. The XcodeGen project specification exists, but a signed installable app and native combat integration are still required.


## Experimental IPA build
The repository now includes a generated Xcode project specification at the repository root (`project.yml`). The GitHub Actions workflow `.github/workflows/ios-ipa.yml` builds an unsigned device archive on a macOS runner and packages it as `FightingEngine-unsigned.ipa`. The artifact must be signed with a valid iOS signing identity before installation on a physical iPhone. This first IPA contains only the SwiftUI import/library shell; the browser combat runtime is not yet integrated into this native target.
