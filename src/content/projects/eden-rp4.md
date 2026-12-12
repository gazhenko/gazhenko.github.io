---
title: Eden RP4
kind: handheld
world: handheld
summary: My fork of the Eden Switch emulator. It installs next to the official app, and each of its fixes switches on per game.
status: Open source
tags: [C++, Vulkan, Android]
started: 2026-12-08
updated: 2026-12-12
weight: 80
links:
  - { label: "The changes on GitHub", href: "https://github.com/gazhenko/rp4pro-switch-tuning/tree/main/eden" }
---

Once the settings and the driver were tapped out, the rest of the frame time was in the emulator. Eden
RP4 is a fork of Eden 0.2.1 that installs as its own app, so the official one and its data stay
untouched.

Most of the fixes are about tiles. The Mali-G77 draws the screen in small tiles, so every render pass
that ends early, or loads an old image it was about to clear, costs a trip to memory:

- **Fewer GPU syncs.** The emulator used to wait for the GPU every time a game waited on it. Skipping
  that took Super Mario Bros. Wonder, Pokémon Brilliant Diamond, Hades and Kirby over the line.
- **Lazy waits.** A game's wait-for-idle no longer ends the render pass. Hades went from 84 passes per
  frame to 14, and from 58.5 fps to 59.8.
- **Clears at the start of a pass**, instead of loading the old image and clearing it afterwards.
- **Query results synced only at fences**, with one barrier fewer after copying them, which had left the
  GPU's fragment unit idle at every sync point. Super Mario Bros. Wonder went from 50.7 fps to 55.1.

The rest are about memory. The G77 can't sample the BC texture formats Switch games use, so emulators
expand them to four to eight times their size. Eden RP4 re-encodes them to ETC2 and EAC, which the GPU
reads natively. Small uniform buffers now stream to the GPU instead of being copied one at a time,
which took Breath of the Wild from 15.6 fps to 20.

It also has a frame-pipeline tracer and per-render-pass GPU timestamps, so each change starts from a
measurement. This is part of [60 fps on a handheld](/work/rp4-switch-tuning/).
