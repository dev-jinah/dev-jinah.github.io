---
title: "When the transaction log fills the disk"
description: "The log file is not something you can delete. How to find out why it is not being cleared, and why switching the recovery model should be the last choice."
category: database
date: 2017-07-01
updated: 2027-01-01
period: half
---

The data file is a few gigabytes, and the log file has grown to dozens. When the disk fills up, every write fails with error `9002`.

The word "log" makes it sound like something you can throw away. SQL Server uses this file to recover data after a sudden shutdown. Delete it in File Explorer and the database may not open again.

## First find out why it is not being cleared

```sql
SELECT name, recovery_model_desc, log_reuse_wait_desc
FROM sys.databases
WHERE name = 'shop';

DBCC SQLPERF (LOGSPACE);
```

`log_reuse_wait_desc` tells you the reason.

- `LOG_BACKUP`: it is waiting for a log backup. This is the most common one.
- `ACTIVE_TRANSACTION`: a transaction is still open. Look for work someone started and forgot.
- `AVAILABILITY_REPLICA`, `REPLICATION`: changes are waiting to be sent to another server.
- `NOTHING`: nothing is blocking it. The file is still large because of something that happened earlier.

In the `FULL` recovery model, old entries are cleared only after a log backup. Take a full backup every night but never a log backup, and the log grows forever.

## Start with a log backup

```sql
BACKUP LOG shop
TO DISK = 'E:\backup\shop_log_20170706.trn';
```

If this disk has no room, write to another one. The backup clears the inside of the log, but the file keeps its size. Shrink it after that.

```sql
USE shop;
DBCC SHRINKFILE (shop_log, 1024);
```

It may not shrink the first time. That happens when the part in use is at the end of the file. Take another log backup and try again.

## What switching to SIMPLE costs you

Search for this problem and many answers tell you to switch to `SIMPLE`, shrink the file and switch back to `FULL`.

```sql
ALTER DATABASE shop SET RECOVERY SIMPLE;
DBCC SHRINKFILE (shop_log, 1024);
ALTER DATABASE shop SET RECOVERY FULL;

-- Needed before log backups can resume
BACKUP DATABASE shop
TO DISK = 'E:\backup\shop_full_20170706.bak';
```

It is quick, but it breaks the chain of log backups. You can no longer take last night's backup and roll forward to two o'clock this afternoon. Switching back to `FULL` does not repair the chain. You need a new full or differential backup.

It is a reasonable move when the service is down and there is nowhere to put a log backup. Just treat the backup on the last line as part of the fix.

## Keep it from happening again

Start by choosing the recovery model you actually need.

- If you must be able to restore to any point in time, use `FULL` and schedule log backups.
- If going back to yesterday is acceptable, use `SIMPLE`. You do not need log backups.

`FULL` without log backups is the worst of both. The disk keeps filling, and you still cannot restore to the moment you want.

Shrinking the log to almost nothing each time does not help either, because writes have to wait while it grows back. Leave it at the size it normally needs, and set an alert for when usage passes a limit.
