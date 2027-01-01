---
title: "Getting only the latest row in each group"
description: "The query behind a screen that shows each device's last status. Why GROUP BY falls short, and what changes when two rows have the same time."
category: database
date: 2018-01-01
updated: 2027-01-01
period: half
---

A table gets a new row every time a device changes status. The screen should show one line per device, with its latest status. It is a common need, and harder than it looks the first time.

## GROUP BY is not enough

```sql
SELECT device_id, MAX(logged_at), status
FROM device_log
GROUP BY device_id;
```

SQL Server rejects this because `status` is not in the `GROUP BY`. MariaDB may run it, depending on its settings, but nothing guarantees that the `status` you get belongs to the latest row. The error is the better outcome.

## Find the latest time and join back

```sql
SELECT d.device_id, d.status, d.logged_at
FROM device_log d
JOIN (
    SELECT device_id, MAX(logged_at) AS logged_at
    FROM device_log
    GROUP BY device_id
) latest ON latest.device_id = d.device_id
        AND latest.logged_at = d.logged_at;
```

This finds the latest time for each device and looks up the matching row. It works most of the time. If a device has two rows with exactly the same time, both come back. That is how a device ends up on the screen twice.

## Number the rows and keep the first

```sql
SELECT device_id, status, logged_at
FROM (
    SELECT device_id, status, logged_at,
           ROW_NUMBER() OVER (
               PARTITION BY device_id
               ORDER BY logged_at DESC, id DESC
           ) AS rn
    FROM device_log
) ranked
WHERE rn = 1;
```

`PARTITION BY` groups the rows by device, and `ORDER BY` puts the newest first within each group. Row number 1 is the latest.

The `id DESC` matters. It settles the order when two times are equal, so the query always returns the same row. Without it, you may get a different one each time.

`WHERE rn = 1` has to go outside because the numbers are assigned after `WHERE` has run. Put it inside and you get an error.

`RANK` is a close relative. It gives equal rows the same number, which is what you want when you need to see everyone in joint first place.

## When the table gets large

```sql
CREATE INDEX ix_device_log_latest
    ON device_log (device_id, logged_at, id);
```

An index in device and time order saves most of the sorting.

Numbering may still mean reading every row. With a thousand devices and hundreds of millions of rows, consider storing the last status in the device table as well. Reads become fast, but every write now has to update two places. Do both in one transaction so that they cannot disagree.

## Rows to test with

- A device with only one row
- A device with no rows at all. If it should appear, start from the device table and use `LEFT JOIN`.
- A device whose two latest rows have the same time

The third is easy to forget. Code that saves several rows at once produces it more often than you would expect.
