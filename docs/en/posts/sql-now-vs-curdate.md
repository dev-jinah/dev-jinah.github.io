---
title: "One day is not always 24 hours: NOW() and CURDATE()"
description: "We limited messages to one per day, and some customers still got two. The cause was a comparison by the second."
category: database
date: 2026-04-03
origin: ["https://velog.io/@jahappy/SQL-%EC%A4%91%EB%B3%B5%EB%B0%9C%EC%86%A1-%EB%B0%A9%EC%A7%80-%EB%B0%A9%EB%B2%95-NOW-vs-CURDATE-%EC%B0%A8%EC%9D%B4"]
---

We had a rule to stop the same message going to someone twice within a day. Some people still received it again the next day, when the rule should have blocked it.

The logic looked fine. The problem was that it compared seconds when we meant days.

## The condition

```sql
created_at >= NOW() - INTERVAL 1 DAY
```

This reads like "since yesterday." It means "within exactly 24 hours of this moment."

## What went wrong

- Previous message: `2026-04-02 09:00:00`
- This attempt: `2026-04-03 09:00:01`

Twenty-four hours before the attempt is `2026-04-02 09:00:01`. The previous message is one second older, so the query does not find it.

If a batch runs at the same time every day, starting one second late is enough to miss yesterday's message and send another.

## The fix

Compare by date.

```sql
created_at >= CURDATE() - INTERVAL 1 DAY
```

This finds everything since midnight yesterday, so it covers both yesterday and today.

If the rule is "once per calendar day," start from midnight today.

```sql
created_at >= CURDATE()
```

## Decide what "a day" means

- `NOW()` includes the time, down to the second.
- `CURDATE()` is the date only, starting at midnight.

Before writing the query, agree on whether "one day" means 24 hours or a calendar day. The same question comes up in daily limits, batch jobs and reports.
