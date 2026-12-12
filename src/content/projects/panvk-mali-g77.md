---
title: PanVK on the Mali-G77
kind: handheld
world: handheld
summary: Mesa's open-source Vulkan driver for Mali GPUs, made to run under a Switch emulator on stock Android, then tuned for one GPU over dozens of builds.
status: Open source
tags: [Mesa, Vulkan, C]
started: 2026-12-05
updated: 2026-12-11
weight: 90
links:
  - { label: "Driver patches on GitHub", href: "https://github.com/gazhenko/rp4pro-switch-tuning/tree/main/panvk" }
---

PanVK is Mesa's open-source Vulkan driver for Arm's Mali GPUs. Eden can load a custom driver, but its
swapchain still goes through Android's own Vulkan loader, and on the Retroid Pocket 4 Pro that path
broke PanVK in four places before a single frame reached the screen:

- **Layout.** PanVK reads a buffer's memory layout through the vendor's gralloc mapper, which an app
  can't load on this Android version. The driver now asks for linear buffers and accepts them as linear.
- **Memory import.** On this gralloc handle the first file descriptor isn't the buffer. The driver now
  finds the one that is.
- **Acquire.** The kernel driver can import sync files but not export them, so acquiring an image
  crashed. Imports now fall back to any sync type that can import.
- **Release.** With no fence to hand to Android's compositor, the screen stayed black. The driver now
  waits on the CPU instead, which costs almost nothing.

Then the tuning, every change behind its own switch and measured: uniform buffers pushed straight into
shader registers, tiler jobs no longer chained on each other, the emulator's threads pinned to the big
CPU cores, less waiting between vertex and fragment work, compute moved to its own job slot, and four
tiler heaps instead of two. Super Mario 3D World went from 55.8 fps on Arm's driver to a locked 60.

Fixes along the way: a compiler crash on uniform loads past 64 KiB (Paper Mario), a crash in Sea of
Stars, a GPU hang in Final Fantasy IV, and a file-descriptor leak that froze Final Fantasy VI after
nine minutes. This is part of [60 fps on a handheld](/work/rp4-switch-tuning/).
