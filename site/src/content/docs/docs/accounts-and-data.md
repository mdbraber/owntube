---
title: Accounts and data
description: Accounts, signing in on devices, and moving your data in and out.
---

## Accounts

Each person gets their own account, with their own history, subscriptions, tags, queue, playlists, recommendations and settings. Create one at `/register`. Passwords are stored as bcrypt hashes.

When you sign up, OwnTube asks for a few topics you like, so recommendations have something to start from.

## Signing in on devices

- **Web**: email and password.
- **TV**: a pairing code shown on the TV, approved from a signed-in browser or phone. Several accounts can be paired to one TV.
- **iPhone and iPad**: sign in on the web page inside the app; the app pairs itself.


## Import and export

Under **Settings → Import & export**:

| | Format |
| --- | --- |
| Import watch history | `watch-history.json` or `watch-history.html` from Google Takeout |
| Export everything | JSON: settings, history, likes and subscriptions |
| Import everything | JSON from another OwnTube server |
| Export subscriptions | OPML |

## Where it is stored

Everything is in one SQLite database on your server. See [Updates and backups](/docs/updates-and-backups/) for how to back it up.
