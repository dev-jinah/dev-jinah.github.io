---
title: "My LEFT JOIN loses rows, or gives me too many"
description: "Rows that should always appear are missing, and one that should appear once comes back twice. Comparing a condition in ON with the same condition in WHERE."
category: database
date: 2025-07-01
updated: 2027-01-01
period: half
---

You want to list every campaign and show its daily schedule beside it if there is one. Campaigns without a schedule should appear too, so you use `LEFT JOIN`.

Here is some practice data.

| Campaign | Schedules |
|---|---|
| 1 Spring | Schedule 1, schedule 2 |
| 2 Summer | Schedule 3 (deleted) |
| 3 Autumn | None |

## Rows that disappear

```sql
SELECT c.id, c.name, s.id AS schedule_id
FROM campaign c
LEFT JOIN schedule s ON s.campaign_id = c.id
WHERE s.type = 'DAILY'
  AND s.deleted = 0;
```

| id | name | schedule_id |
|---|---|---|
| 1 | Spring | 1 |
| 1 | Spring | 2 |

Summer and Autumn are gone. `LEFT JOIN` puts an empty schedule beside Autumn. Then `WHERE` checks `s.type = 'DAILY'`, and an empty value does not pass. The result is the same as an `INNER JOIN`.

Move the conditions to `ON`.

```sql
SELECT c.id, c.name, s.id AS schedule_id
FROM campaign c
LEFT JOIN schedule s
  ON s.campaign_id = c.id
 AND s.type = 'DAILY'
 AND s.deleted = 0;
```

| id | name | schedule_id |
|---|---|---|
| 1 | Spring | 1 |
| 1 | Spring | 2 |
| 2 | Summer | NULL |
| 3 | Autumn | NULL |

- `ON` decides **what to attach**. If there is nothing to attach, the left side stays.
- `WHERE` decides **what to keep**. It can remove the left side too.

When you see a condition on the right-hand table in `WHERE`, look again. `IS NULL` is the exception. It is used on purpose, to find rows with nothing attached.

## Rows that multiply

Spring still appears twice, because it has two schedules. A join makes one row for every match.

It is tempting to add `DISTINCT`. The schedule numbers differ, so nothing goes away. Leave the number out and the repeat goes away, but you still have not dealt with why it was there. Decide on the question first: which of the two should be shown?

If it is the latest, reduce the schedules to one per campaign, and then join.

```sql
SELECT c.id, c.name, s.id AS schedule_id
FROM campaign c
LEFT JOIN (
    SELECT campaign_id, MAX(id) AS id
    FROM schedule
    WHERE type = 'DAILY' AND deleted = 0
    GROUP BY campaign_id
) latest ON latest.campaign_id = c.id
LEFT JOIN schedule s ON s.id = latest.id;
```

| id | name | schedule_id |
|---|---|---|
| 1 | Spring | 2 |
| 2 | Summer | NULL |
| 3 | Autumn | NULL |

Now there is one row per campaign. Make sure the right side has only one row before you join, and rows never multiply, however many tables you add.

## Totals go wrong more quietly

In a list, you can see something twice. In a total, you cannot. Join payments and deliveries to an order, and two payments with three deliveries make six rows, which counts each payment three times. When you join more than one and add up, total each one first and join afterwards.

Be careful when counting, too.

```sql
SELECT c.id,
       COUNT(*)    AS wrong,
       COUNT(s.id) AS schedules
FROM campaign c
LEFT JOIN schedule s ON s.campaign_id = c.id AND s.deleted = 0
GROUP BY c.id;
```

Autumn has no schedule, yet `COUNT(*)` gives 1, because it counts the row with the empty schedule. `COUNT(s.id)` counts only values that are not empty, and gives 0.

## Habits for checking

- Count the rows each time you add a join. Say first whether it should equal the number on the left.
- Put all three cases in your test data: no match, one match and two.
- If there should only ever be one, record that promise as a `UNIQUE` constraint. Then no query has to worry about it.
