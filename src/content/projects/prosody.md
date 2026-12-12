---
title: Prosody
kind: app
summary: Read along while the audiobook plays. An iPhone ebook reader that streams the matching audiobook from your own Plex server and marks the paragraph being read.
status: In development
tags: [iPhone, SwiftUI, Plex, MLX]
started: 2026-10-10
updated: 2026-11-08
weight: 85
cover: ../../assets/projects/prosody/verse.jpg
coverAlt: A poem from Alice's Adventures in Wonderland in Prosody's dark reader, with a pink bar in the margin beside the verse being narrated.
gallery:
  - { src: ../../assets/projects/prosody/playing.jpg, alt: "The first chapter of Alice in the light reader, with the narrated paragraph marked in the margin and the player at the bottom." }
---

Open a book, tap Listen along, and a bar in the margin follows the narrator paragraph by paragraph,
like the verse marker in a Bible app. Tap any paragraph to jump the audio there. Scroll away to look
something up, and one button brings you back to the narrator.

The books and the audio both come from your own machines. A small server reads your ebook library,
pairs each book with its audiobook in Plex, and queues it for alignment. A worker on a Mac lines the
text up with the audio on the Apple GPU. A book with nearly three hours of audio takes about 30 seconds.

Your place syncs three ways: across your devices, back to Plex so other Plex apps resume at the same
spot, and from Plex when you last listened somewhere else.
