---
title: Requirements
description: What the server and the clients need.
---

## Server

- **Docker** with Docker Compose v2, on Linux or macOS. Unraid works too.
- **Memory**: about 1 GB for both containers. Add about 500 MB if you enable the PO-token browser.
- **Disk**: a few hundred MB for the images and database, plus the gateway's image cache (1 GB by default, configurable).
- **Network**: outbound internet access. A residential connection works best. YouTube challenges datacenter addresses far more often, and challenges IPv6 ranges sooner than single IPv4 addresses, so the gateway uses IPv4 by default.

To build from source without Docker you need Node.js 24 or later and pnpm 9. See [Development](/docs/development/).

## Reaching the server

On your home network, `http://<server>:3000` is enough for the web app and the TV apps.

You need [HTTPS on a domain name](/docs/reverse-proxy/) for:

- the iPhone and iPad app outside your home network
- installing the web app as a PWA
- casting from most browsers
- podcast feeds and WebSub push, which need a small public server (see [Podcast feeds](/docs/podcast-feeds/))

A VPN such as Tailscale or WireGuard is a good way to reach a home server from outside without exposing it.

## Clients

| Client | Needs |
| --- | --- |
| Web | A current Chrome, Edge, Firefox or Safari. |
| Apple TV | tvOS 16.4 or later. Built and installed with Xcode. |
| Android TV, Fire TV | Android 7 or later on an ARM device. Installed as an APK. |
| iPhone, iPad | iOS 17 or later. Built and installed with Xcode. |
