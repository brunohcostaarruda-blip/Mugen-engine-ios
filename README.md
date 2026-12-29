# Fighting Engine

An original MUGEN-compatible 2D fighting engine project. The first runtime target is native iPhone; compatibility is being implemented and tested incrementally.

## Architecture
- iOS experimental app: SwiftUI host with WKWebView, bundling the compiled game UI and TypeScript browser runtime from `dist/`.
- Browser runtime: TypeScript adapters and combat prototype in `src/engine` and `src/main.ts`; ZIP imports use the iOS WebView file input and persist in IndexedDB.
- Portable C++20 core: source scaffold in `engine-core`; it is not yet linked into the iOS app or used by the current combat runtime.

## Current implementation
- Reads character DEF metadata, selects the actual character DEF when storyboard DEFs are also present, and resolves local/shared dependencies.
- Parses CMD command definitions and timing defaults; includes an initial deterministic recognizer for ordered symbolic input sequences, including explicit key-release events for `~D`/`~x`, directional wildcards such as `$D`/`$F`, held-input tokens `/D` and frame-counted holds such as `/3D`, and the `command.buffer.time` activation window; keyboard/touch direction changes and releases can now trigger CMD checks in the browser prototype. Matched command names are passed into CNS State -1 command triggers, allowing supported ChangeState controllers to start a special state.
- Parses CNS statedef metadata, character constants, controller types, triggers and raw controller fields from character-local CNS files.
- Adds a single-opponent CNS target subset: confirmed hits expose `NumTarget`, `TargetLife` and `TargetState`; `TargetLifeAdd` and `TargetState` can affect that opponent. Target IDs and multi-target semantics are explicitly unsupported and reported.
- Includes an initial deterministic CNS runtime subset for state entry, arithmetic/logical expressions, numeric/time comparisons, ChangeState/SelfState, ChangeAnim, VelSet/VelAdd, PosSet/PosAdd, LifeAdd, PowerAdd, CtrlSet, VarSet/VarAdd, FVarSet/FVarAdd, LifeSet and PowerSet and structured HitDef events; `var(n)` and `fvar(n)` can be read in supported trigger/value expressions. The browser simulation now ticks the imported runtime, applies animation/position/velocity/life events, respects the CNS `ctrl` flag for manual movement/basic attacks, and processes global State -1 command triggers. Structured HitDef data can supply prototype hit damage/guard damage when an AIR Clsn1 contact occurs; hitstun, knockback, a brief hit flash, and a simplified opponent hitstun/knockdown/down-time/recovery state sequence are also implemented. Player 2 uses procedural placeholder poses, not imported MUGEN states. This is still not full MUGEN hit resolution or opponent state logic. Unsupported expressions/controllers are reported rather than executed.
- Parses AIR actions, frame timing, LoopStart, flips, Clsn1/Clsn2, and inherited default collision boxes.
- Parses MUGEN stage DEF metadata, camera/player/stage settings, background layers, sprite references and background-controller sections.
- Imports stage ZIPs, decodes referenced SFF v1/v2 sprites and renders static/AIR background layers with a subset of BGCtrl behavior over the built-in training arena; full MUGEN stage replacement, camera/player bounds and all blend/controller semantics remain incomplete.
- Reads SFF v1/v2 directory metadata.
- Decodes the KFM SFF v2 sprite formats used by its AIR frames (5-bit indexed LZ5) and applies the selected embedded palette.
- Validates ZIP entry paths, duplicate case-insensitive names, file count and expanded-size limits before parsing in the browser; the native iOS importer now independently validates ZIP central-directory paths and declared expansion sizes before storing the file.
- Imports a character or stage ZIP in the browser; stage packages are inspected for metadata, background layers and SFF dependencies.
- Imports a Player 1 character ZIP, prepares its AIR animations, and renders the real KFM sprites for idle, walking, jumping, and the four basic standing/air attacks.
- Supports a separate Player 2 character ZIP import, independent SFF sprite decoding/cache and AIR animation playback. A deterministic tactical CPU policy now controls Player 2 in 1P vs CPU mode, approaching, guarding, spacing and selecting attacks from distance/timing. Eight selectable difficulty levels change reaction, jump and attack cadence. Watch Mode lets two imported fighters run autonomously; Player 1 and Player 2 use the same lightweight decision policy. Matches stop on defeat and can be restarted. CPU hit detection uses the imported Player 2 AIR Clsn1 boxes and currently applies simplified fixed damage to Player 1. This is an early gameplay AI, not the original MUGEN AI/CNS AI interpreter. When available, common MUGEN action numbers 5000 (hit), 5050 (lying/knockdown) and 5060 (get-up) are selected for the opponent; missing actions fall back to action 0/procedural poses.
- Uses a fixed 60 Hz simulation loop and AIR Clsn1 boxes for the prototype's basic hit detection. The built-in training stage is rasterized once to an offscreen canvas and reused during rendering to reduce per-frame drawing work.
- Adds a control settings panel with Classic (original CMD combinations) and Mobile (four configurable extra skill buttons) modes. After importing a character, each mobile skill button can be mapped to a named CMD command and forwards that command to compatible CNS State -1 controllers; this does not bypass missing CNS behavior or guarantee every character skill works.
- Includes an original, simple training stage with a layered skyline, distant hills, sunset, and perspective floor.
- The experimental IPA hosts the compiled web runtime inside the native WKWebView. Character and stage ZIPs are selected through the web interface; the character library is persisted in the WebView's IndexedDB storage.
- Includes deterministic AIR playback and parser tests plus the C++ core build check.
- The KFM ZIP is not bundled into the current IPA; import the archive separately. Its included readme states a Creative Commons non-commercial license.

## Compatibility status
The browser-based KFM visual/runtime slice is a playable prototype, not a full MUGEN implementation. Full CNS variable/controller semantics and complete CMD token semantics/special-move rules, complete hitflag/guardflag semantics and authentic character-specific knockdown/recovery states, SND decoding/playback, stage background rendering/animation, background controller execution, storyboards, full Player 2 CNS runtime/command input, and complete MUGEN AILevel/character AI interpreter remain incomplete. The experimental IPA packages the compiled web runtime in a native WKWebView shell, but does not yet link the C++ engine-core scaffold or implement a native combat renderer. Character ZIPs are still imported by the in-app web interface and are not preloaded. Compatibility claims are limited to the features listed above and tests that pass in CI.

## Build and test
- npm install
- npm test
- npm run build
- cmake -S engine-core -B build
- cmake --build build

See docs/ARCHITECTURE.md for the implementation roadmap.

## Demo character
- Kung Fu Man is the first target character. Import the original KFM ZIP to load its sprites and AIR animations into the web prototype.
- The public repository does not bundle KFM's non-commercial assets. The current arena still uses a placeholder opponent; only Player 1 uses the imported KFM sprite animations.
