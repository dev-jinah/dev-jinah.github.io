---
title: "Design a history table for the day you delete from it"
description: "History only grows. How to remove old data at once with MariaDB partitions and keep queries fast."
category: database
date: 2022-07-01
updated: 2027-01-01
period: half
---

A table that records who changed what is easy to create. The trouble comes years later, when it is the largest one you have. A `DELETE` of old rows takes hours, and the disk space does not come back.

## Store it by period

```sql
CREATE TABLE audit_log (
    id         BIGINT       NOT NULL AUTO_INCREMENT,
    actor      VARCHAR(100) NOT NULL,
    action     VARCHAR(20)  NOT NULL,
    target     VARCHAR(200) NOT NULL,
    detail     TEXT,
    created_at DATETIME     NOT NULL,
    PRIMARY KEY (id, created_at),
    KEY idx_target (target, created_at)
)
PARTITION BY RANGE (TO_DAYS(created_at)) (
    PARTITION p2026q4 VALUES LESS THAN (TO_DAYS('2027-01-01')),
    PARTITION p2027q1 VALUES LESS THAN (TO_DAYS('2027-04-01')),
    PARTITION pmax    VALUES LESS THAN MAXVALUE
);
```

It looks like one table, but each quarter is kept in its own file. To delete a quarter, you throw the file away.

```sql
ALTER TABLE audit_log DROP PARTITION p2026q4;
```

It finishes quickly however many rows there are, and the space is free at once.

## Why the date is in the primary key

In MariaDB and MySQL, every unique key must include the column used for partitioning. That is why the primary key is `(id, created_at)`. The cost is that `id` alone is no longer guaranteed to be unique, and foreign keys are not allowed.

For a history table, that is usually fine. For orders or members, which are linked to other tables, think again.

## Without a date, it searches everything

With a condition on `created_at`, only the matching partitions are read. Without one, all of them are, and it may be slower than before. Make the period required on the search page, with the last month as the default.

The `partitions` column of `EXPLAIN` shows how many are read.

## Create the next quarter early

`pmax` is the safety net. Anything after the last defined period goes there. Without it, inserts fail the moment that period ends.

Split `pmax` before the next quarter begins.

```sql
ALTER TABLE audit_log REORGANIZE PARTITION pmax INTO (
    PARTITION p2027q2 VALUES LESS THAN (TO_DAYS('2027-07-01')),
    PARTITION pmax    VALUES LESS THAN MAXVALUE
);
```

This is quick while `pmax` is empty. Once it holds data, moving the rows takes a long time. Do not rely on a calendar. Make it a scheduled job, and alert if any row appears in `pmax`.

## What to record

- Who, when, what, and the value before and after. If you keep only the request body, you will not know what it was before.
- Mask passwords, tokens and private keys before saving.
- If it includes names or phone numbers, check how long you may keep them. History is personal data too.
- Decide whether to record failed attempts. Attempts without permission are worth keeping.

## Only if you need it

For a few million rows, an index and deleting in batches are enough. Partitions make sense when you delete by period, always query by period, and the data keeps growing. If any of the three is missing, you may only be adding complexity.
