---
title: Tintype
kind: app
summary: Self-hosted client galleries for photographers. Upload a shoot, send one private link, and your client can view, favorite and download.
status: In development
tags: [Self-hosted, Docker, Kubernetes]
started: 2026-11-22
updated: 2026-12-02
weight: 80
---

Tintype is one container. Run it on a VM with Docker Compose or on Kubernetes with the Helm chart.
Photos live on local disk or in any S3-compatible bucket. With Cloudflare R2, clients download
straight from the bucket.

Galleries are private by default: unguessable links, an optional password, an expiry date and a
download PIN. Clients don't need accounts, and there's no tracking and no third-party requests.

It's in early development, and "Tintype" is a working title.
