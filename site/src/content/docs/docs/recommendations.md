---
title: Recommendations
description: How the recommender works and how to steer it.
---

OwnTube's recommender runs on your server, on your own history. It doesn't use other people's data or any outside service.

## What it uses

- the titles, tags and channels of videos you watch, like, save and queue
- videos you dislike, ignore or mark *not interested*, as signals against
- channels you told it not to recommend
- the keywords you chose when you set up your account

It looks for videos related to what you watched and scores them by how well they match your interests, giving recent activity more weight. Then it spreads the results out, so one channel or topic doesn't fill the whole page, and adds some exploration so the feed doesn't keep narrowing.

New accounts start from trending and related videos until there is enough history. Importing your Takeout history skips that phase.

## The Algorithm page

**Algorithm** in the sidebar shows what the recommender has learned:

- your viewing stats
- the keywords and topics with the most weight, which you can add to or remove
- settings, such as keeping channels you already subscribe to out of recommendations, so they show you new channels

## Steering it

On any video card, open the **⋯** menu:

- **Ignore** removes the video from your feeds.
- **Don't recommend channel** keeps a channel out of recommendations for good.
- **Mark watched** hides a video without having to play it.

Likes, dislikes and saves count too.
