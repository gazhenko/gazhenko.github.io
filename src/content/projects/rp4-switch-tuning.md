---
title: 60 fps on a handheld
kind: handheld
world: handheld
summary: Switch games at full 720p on a $200 Android handheld, the Retroid Pocket 4 Pro. 30 of the 36 games on it now hit their target frame rate.
status: Open source
tags: [Android, Vulkan, Eden]
started: 2026-12-05
updated: 2026-12-12
weight: 100
links:
  - { label: "Results and patches on GitHub", href: "https://github.com/gazhenko/rp4pro-switch-tuning" }
---

The Retroid Pocket 4 Pro has a MediaTek Dimensity 1100, a Mali-G77 GPU and 8 GB of memory. The goal
is every Switch game on it at full speed in the Eden emulator, under three rules: 720p for every game,
never a lower resolution to hit a number; 60 fps for games that run at 60 on a Switch and a steady 30
for the rest; and a measurement behind every number.

Most public reports for this device run heavy Switch games at half or three-quarter resolution, often
with crashes. Every heavy game with a public report now runs as well or better here, at full 720p.

| Game | Where it started | Now |
| --- | --- | --- |
| Super Mario 3D World | 25.2 | 60.0 |
| Bowser's Fury | 26.6 | 59.9 |
| Super Mario Bros. Wonder | 35.8 | 59.9 |
| Hades | 36.0 | 60.0 |
| Pokémon Brilliant Diamond | 30 (the game's cap) | 59.7 |
| Zelda: Link's Awakening | 43.7 | 59.2 |
| Zelda: Breath of the Wild | 15.6 | 24.3, aiming for 30 |

Frames per second at 720p handheld.

## How

Emulator settings took Super Mario 3D World from 25 fps to the mid-50s, and then ran out. The rest
came from three places:

- **An open-source GPU driver.** I made [PanVK](/work/panvk-mali-g77/), Mesa's Vulkan driver for Mali,
  run under Eden on stock Android, then tuned it for the G77. It also fixed a crash in Sea of Stars, a
  GPU hang in Final Fantasy IV and a freeze in Final Fantasy VI.
- **Arm's own driver where it's faster**, with a small shim that pins the emulator to the big CPU
  cores. Per-game configs pick the faster driver for each game.
- **[My own build of Eden](/work/eden-rp4/)**, with fixes switched on per game.

Some games cap themselves at 30 fps by waiting two screen refreshes per frame. Running those at a 200%
speed limit makes them draw 60 frames a second while gameplay stays at normal speed, checked against
dialog and walking timing.

## How it's measured

A Mac drives the handheld over adb. It launches a game, plays it to the same test scene with scripted
controller input, waits for shaders to compile, and records frame times from Android's compositor for
25 to 30 seconds, usually twice. A change is kept only if the frame rate goes up and a screenshot shows
the game still renders correctly. Driver builds also go through hang tests and long soaks before they
become the default.

What didn't help is written down too, so nobody has to retry it: vsync modes, DMA accuracy, ASTC
modes, MediaTek's game-driver package (an empty stub), performance hints, spinner threads, and lowering
the resolution, which the rules rule out anyway.
