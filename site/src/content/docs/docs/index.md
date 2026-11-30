---
title: Introduction
description: What OwnTube is, what it does, and how the docs are organised.
---

OwnTube is a YouTube client that runs on your own server. One server runs the web app and a gateway that talks to YouTube. The web app, the TV apps and the iPhone app all connect to that server, so history, the queue, playlists and settings are the same on every screen.

You don't need a Google account, an API key, or an Invidious or Piped instance.

## What you get

- **A web app** for desktop, tablet and phone, installable as a PWA.
- **A TV app** for Apple TV, Android TV and Fire TV.
- **An iPhone and iPad app** with background playback, Picture-in-Picture and a mini player.
- **Accounts** for everyone in the household, each with their own history, subscriptions and recommendations.
- **A recommender** that runs on your own watch history, on your server.
- **Podcast feeds, hooks and API tokens** to connect OwnTube to other apps.

## Where to start

1. [How it works](/docs/how-it-works/): the web app, the gateway and the clients.
2. [Requirements](/docs/requirements/): what the server needs.
3. [Installation](/docs/installation/): a running server in a few minutes with Docker Compose.
4. [Reverse proxy and HTTPS](/docs/reverse-proxy/): for a domain name, outside access and the iPhone app.

After that, install the [TV app](/docs/tv/) or the [iPhone app](/docs/iphone-and-ipad/), or read [Using OwnTube](/docs/home-page/) for a tour of the features.
