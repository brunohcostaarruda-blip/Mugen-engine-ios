# Fighting Engine — architecture

## Product decision
- First runtime target: native iOS (iPhone).
- Primary goal: progressively maximize MUGEN character and stage compatibility.
- The web app remains a development/demo surface, not the product architecture.
- Original implementation; no copied Tarunk code and no claim of universal compatibility.

## Layers
1. Native iOS shell (SwiftUI): ZIP document picker, security-scoped URLs, Documents/Characters library and Files app sharing,
   touch input, app lifecycle, audio session and Metal-backed presentation.
2. Portable engine core (C++20): deterministic 60 Hz simulation, fighter instances,
   state machine, collision resolution, camera and event dispatch. No UIKit dependency.
3. Format adapters: DEF/INI metadata, AIR animation, SFF v1/v2 sprites, SND audio,
   CMD command definitions, CNS state data and stage DEF/background data.
4. Asset pipeline: ZIP validation, path normalization, bounded extraction, asset indexing,
   duplicate detection and diagnostics.
5. Compatibility layer: explicit support matrix and fixtures for real character packs.

## Compatibility implementation order
- M0: repository/build hygiene and architecture boundaries.
- M1: robust DEF/INI and AIR parsers with automated fixtures (initial foundation).
- M2: SFF v1/v2 header, palette and sprite decoding; validate with independent fixtures.
- M3: CNS state/controller parser plus an initial deterministic runtime subset; next: variables, complete MUGEN trigger semantics and remaining controller types.
- M4: CMD command buffering and input recognition (initial ordered-token recognizer implemented); next: full MUGEN token semantics and runtime integration.
- M5: stage DEF parsing (initial metadata/background layer index implemented); next: SFF-backed layer rendering and BG controllers. SND decoding/playback remains pending.
- M6: hit/guard boxes, state transitions, physics, rounds and deterministic replays.
- M7: native iOS document import, persistent library, touch HUD and performance profiling.

## Non-negotiable rules
- Never trust ZIP paths; reject traversal, absolute paths, case-insensitive duplicate paths, excessive entry counts and oversized expanded archives.
- Preserve original asset names while normalizing lookup keys case-insensitively.
- Report unknown directives; never silently pretend they are supported.
- Keep simulation fixed-step and deterministic; rendering does not control simulation time.
- Add a fixture and regression test for every compatibility feature.
- Tie compatibility claims to tested fixtures and documented support levels.

## Current status
- DEF parsing selects the character definition among storyboard DEFs, resolves character-local files and reports missing/shared dependencies.
- CMD parsing reads named commands, timing defaults and alternate motion sequences; an initial deterministic recognizer matches ordered symbolic input sequences within each command's time window. Initial support now includes release tokens (`~`), held tokens (`/` with optional minimum frame count), directional wildcards (`$D`/`$F`), and `command.buffer.time`; advanced token rules and full buffering semantics remain incomplete. The browser prototype feeds relative directional transitions, attack presses/releases and held-input state into the recognizer; matched names are supplied to global CNS State -1 command triggers, where supported ChangeState controllers can enter special states.
- CNS parsing reads Statedef metadata, selected character constants, controller types, trigger expressions and raw controller fields from character-local CNS files.
- The runtime models one confirmed opponent target per fighter and supports a bounded subset of `NumTarget`, `TargetLife`, `TargetState`, `TargetLifeAdd` and `TargetState` controller behavior. Target IDs and multi-target semantics remain unsupported; ID-specific controllers are diagnosed rather than applied to an ambiguous fighter.
- The native SwiftUI importer validates the ZIP end record and central directory before copying an archive into Documents/Characters. It rejects traversal/absolute/drive paths, case-insensitive duplicates, ZIP64/multi-volume archives, oversized entries and excessive expanded totals. It stores validated ZIPs but does not yet extract or activate character assets in the native engine.
- The initial CNS runtime supports state entry, the `ctrl` trigger variable, and a small controller subset: ChangeState/SelfState, ChangeAnim, VelSet/VelAdd, PosSet/PosAdd, LifeAdd, PowerAdd, CtrlSet, VarSet/VarAdd, FVarSet/FVarAdd, LifeSet and PowerSet and structured HitDef events, with `var(n)`/`fvar(n)` expression reads, with arithmetic, logical operators, parentheses and numeric/time comparisons. Global State -1 command triggers are processed before the active state. The browser simulation applies animation, position, velocity and life events, advances custom-state movement using CNS velocity, and respects `CtrlSet` when accepting manual movement/basic attacks; HitDef data is normalized into damage/guard damage, pause times, ground/air/guard velocities and hitstun durations; the browser prototype applies AIR Clsn1 contact damage, basic hit pause, knockback, and a simplified Player 2 hitstun/knockdown/down-time/recovery sequence with procedural placeholder poses. The built-in stage is cached to an offscreen canvas to avoid rebuilding gradients and background geometry every rendered frame. Hitflag/guardflag rules, full collision resolution and authentic opponent CNS state logic remain incomplete. Unsupported expressions and controllers are surfaced; this is not full MUGEN CNS compatibility.
- AIR parsing handles frame records, LoopStart, flips, Clsn1/Clsn2 and inherited default collision boxes.
- Stage DEF parsing reads stage metadata, camera/player/stage settings, BG layers, sprite references and background-controller sections. Stage ZIP import resolves and decodes referenced SFF sprites, then renders static/AIR background layers with a subset of BGCtrl behavior over the built-in training arena; complete MUGEN stage replacement and all camera/blend/controller semantics remain incomplete.
- ZIP inspection rejects unsafe paths, case-insensitive duplicate names, archives with over 50,000 files, individual entries over 512 MiB and expanded archives over 2 GiB.
- SFF v2 decoding supports the 5-bit indexed LZ5 sprites referenced by the supplied KFM AIR animations, including embedded palette application.
- The browser prototype can import a Player 1 ZIP and a separate Player 2 ZIP, decode/cache each fighter's referenced SFF v2 sprites independently, and play each character's AIR animations. Player 2 selects common action numbers 5000/5050/5060 for hit/knockdown/get-up when those actions exist, otherwise it falls back to action 0 and procedural poses. Player 1 retains basic idle/walk/jump/attack playback and AIR Clsn1-based prototype hit detection in a fixed 60 Hz loop.
- The C++ core remains a simulation skeleton. The SwiftUI shell has a project.yml/XcodeGen specification and an unsigned IPA workflow, but the native app still does not load the browser combat runtime or activate imported characters; a signed installable app and device profiling remain pending.
- Full CNS variable/trigger semantics and remaining controllers, full MUGEN state/controller semantics, complete CMD token semantics, exact HitDef flag matching, full collision resolution, full Player 2 CNS/command execution and authentic character-specific hitstun/knockdown/recovery semantics, SND playback, complete imported stage replacement/BG controller semantics/storyboards, AI and native iOS ZIP extraction/activation are not implemented.

## Demo roster decision
The first demo fighter is Kung Fu Man (KFM). The browser prototype loads its original sprites and AIR animations from a user-imported ZIP. The uploaded archive's readme identifies KFM as non-commercial content; therefore, the binary package is not committed to this public repository. Player 2 can now load a separate ZIP and play its own SFF/AIR animations; its CNS runtime and full character-specific reactions remain incomplete. Do not describe this slice as full MUGEN compatibility: the CNS/CMD runtime and audio/gameplay systems remain future milestones.


## CPU opponent and Watch Mode
The browser prototype includes a deterministic frame-driven tactical policy for the CPU opponent. In 1P vs CPU, the player controls P1 while the CPU controls P2. Watch Mode requires two imported characters with renderable AIR/SFF data and runs both fighters autonomously. The policy currently handles approach/spacing, timed attacks, defensive guarding and occasional jump decisions. P2 attack contact uses P2 AIR Clsn1 against P1; damage and reactions remain simplified. The CNS expression evaluator now exposes AILevel (clamped to 0-8), and the selected CPU difficulty is passed to CPU-controlled fighters. This is only trigger-variable support: native MUGEN AI activation rules, character-specific AI logic and full opponent state simulation remain incomplete.


## CPU difficulty and match flow
The browser prototype exposes eight deterministic CPU difficulty levels that tune reaction windows and attack/jump cadence. The match loop detects defeat/draw, freezes the round and displays the result until reset. These settings are prototype tuning controls, not MUGEN's native AILevel or character-specific AI code.


Player 2 CPU attack selection first tries the conventional action IDs (200/210/230/240), then falls back to imported AIR actions that contain Clsn1 hitboxes. This improves support for characters that use different attack action numbers, but it is still heuristic and not a character-specific command/AI profile.
