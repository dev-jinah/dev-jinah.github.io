---
title: "I deleted millions of rows. Why is the SQL Server file still the same size?"
description: "Deleting old rows does not free disk space. The difference between file size and used space, what the SHRINKFILE options do, and what to think about first."
category: database
date: 2017-01-01
updated: 2027-01-01
period: half
---

The disk is full, so you delete millions of old log rows. The delete finishes, but the free space on the disk has not changed. Did something go wrong?

Nothing did. SQL Server does not hand the space back to the operating system. It keeps it inside the file for the data that comes next.

## Look at file size and used space separately

```sql
SELECT name,
       size / 128 AS file_mb,
       CAST(FILEPROPERTY(name, 'SpaceUsed') AS int) / 128 AS used_mb
FROM sys.database_files;
```

A page is 8 KB, so dividing by 128 gives megabytes. `file_mb` is the space taken on disk, and `used_mb` is how much of it holds data. The difference is the most you can get back.

If the used space has not gone down either, look at the table before you touch the file. Was it really the largest one? Does it have a clustered index? In a table without one, empty pages can stay with the table after a `DELETE`.

## Shrinking the file

```sql
-- Target size in MB
DBCC SHRINKFILE (shop_data, 20480);
```

There are two options with confusingly similar names.

- `NOTRUNCATE` moves pages from the end of the file into gaps near the front. The file stays the same size.
- `TRUNCATEONLY` cuts off the empty space at the end of the file. It moves nothing.

Run `TRUNCATEONLY` alone and the file may barely shrink. A single piece of data near the end is enough to stop it.

```sql
DBCC SHRINKFILE (shop_data, NOTRUNCATE);   -- 1
DBCC SHRINKFILE (shop_data, TRUNCATEONLY); -- 2
```

Run in this order, the two commands do the job. `SHRINKFILE` with a target size performs both steps, so the single line above is usually all you need.

## Shrinking leaves your indexes in a mess

Moving pages from back to front scrambles the order of the indexes. [Microsoft's documentation](https://learn.microsoft.com/en-us/sql/relational-databases/databases/shrink-a-file) recommends rebuilding them afterwards. A rebuild needs free space too, so the file grows again. Leave some room and do not shrink to the exact size in use.

This is also why shrinking should not be a scheduled job. If a file shrinks every week and grows back every week, that is simply the size it needs. Do it once, after a large delete that will not be refilled. Keep `AUTO_SHRINK` off for the same reason.

## Delete in small batches

Deleting millions of rows in one statement writes all of it to the transaction log. You set out to free space and end up filling the disk with the log file.

```sql
DECLARE @rows int = 1;

WHILE @rows > 0
BEGIN
    DELETE TOP (5000)
    FROM access_log
    WHERE created_at < '2017-04-01';

    SET @rows = @@ROWCOUNT;
END
```

Before deleting, check the backup and run `SELECT COUNT(*)` with the same condition. If the date you counted with is not the date you delete with, you lose more than you meant to.

## Keep it from filling up again

Decide how long to keep the rows when you create a table that only grows. With one partition per period, you can empty an old period in one step, which is faster than `DELETE` and writes far less log.
