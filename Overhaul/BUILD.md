# Building RLCareer Overhaul v1.0.0

For installation, see the [player guide](README.md). The [official release](https://github.com/ettygdev/RLCareer-Overhaul/releases/tag/v1.0.0) includes the media in both the standalone executable and the executable inside the ZIP.

This source snapshot is for reference under the [license](LICENSE). A checkout alone cannot reproduce the executable. The release environment uses Windows x64, Node.js with --build-sea (26.13.1), Python, MSVC x64 and the BakkesMod SDK including imgui_bm.zip.

The build expects separately supplied components under vendor (FilstaNet resources, llama.cpp b13331 and vgmstream), their license files in bin, and media inputs including rl-music-background.wav, timeout-background.wav, portraits and team logos. See the [notices](THIRD-PARTY-NOTICES.txt) and the resource list in build.cjs. Integration tests also use local Hub 0.2.0-beta.38 fixtures in .build/engine and .build/data.

From this directory in an x64 Developer Command Prompt with those inputs available, the release build sequence is

```bat
build-camera.cmd "<SDK>"
build-career-session.cmd "<SDK>"
build-native-titles.cmd "<SDK>"
build-native-ranked.cmd "<SDK>"
build-title-probe.cmd "<SDK>"
node build.cjs
bin\RLCareer-Overhaul.exe --version
bin\RLCareer-Overhaul.exe --license
```
