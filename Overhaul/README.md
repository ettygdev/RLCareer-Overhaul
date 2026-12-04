# Build RLCareer Overhaul

This directory contains the mod source for v0.11.16. The user-facing download is a single Windows x64 executable.

## Build on Windows

Install Node.js x64 with `--build-sea` support, Python, the MSVC x64 tools and the BakkesMod SDK. From an MSVC x64 developer prompt in this directory, run the following commands with your SDK directory.

```bat
build-camera.cmd "<path to BakkesMod SDK>"
build-career-session.cmd "<path to BakkesMod SDK>"
build-native-titles.cmd "<path to BakkesMod SDK>"
build-title-probe.cmd "<path to BakkesMod SDK>"
node build.cjs
```

The executable is written to `bin/RLCareer-Overhaul.exe`. The camera build expects the SDK's `imgui_bm.zip`. Runtime hooks use the user's installed Hub, RLBot, BakkesMod and Rocket League. The native menu delta header is used only when an installed movie matches a supported fingerprint. Its generator accepts local originals and locally assembled patches. The game movies are separate from this source tree.

Local builders can provide optional `assets/rl-music-background.wav` and `assets/timeout-background.wav` files, and portrait files listed in `assets/coach-portraits/sources.json`. Use copies you have permission to use. The source builds without optional media. The official executable includes the intermission and technical timeout audio and coach portraits. See the [license](LICENSE) for permitted use.

## Verify the build

Run `node test.cjs` and `node --test test-career-session.cjs`. Additional Node tests cover coaching, recruitment, training and match officials. The Python bot suites use the Hub's Python runtime and RLBot resources. Manager Career is the intended mode. Player Career support has received partial testing.

## Local integration

The launcher loads the Hub integration, installs supported RLBot hooks and prepares its BakkesMod plugins. The retained Rocket League session uses local RCON and a local bridge scoped to the Hub-launched game process. Launching with `--no-rl-session` disables the retained session integration. Close the Hub and run `RLCareer-Overhaul.exe --restore-bot-hooks` to restore supported native RLBot hooks. Launch **RL Career Hub.exe** directly to use the base Hub.
