---
title: "Why SQL Server uses almost all of your memory"
description: "A full memory graph is not always a leak. What the default setting really means, and how to choose a limit."
category: database
date: 2017-07-01
updated: 2027-01-01
period: half
---

You open Task Manager and SQL Server is using nearly all the memory. It drops after a restart, and a few days later it is full again. It looks exactly like a memory leak.

## It is designed that way

SQL Server keeps the data it reads from disk in memory, so that the next request does not have to go back to the disk. More memory makes it faster, so it takes as much as it is allowed to.

The question is how much that is. The default for `max server memory` is `2147483647` MB. In other words, there is no limit. SQL Server does give memory back when Windows says it is running low, but by then other programs may already be slow or dropping connections.

## Check the current state

```sql
SELECT physical_memory_in_use_kb / 1024 AS used_mb
FROM sys.dm_os_process_memory;

SELECT name, value_in_use
FROM sys.configurations
WHERE name = 'max server memory (MB)';
```

Depending on the settings, Task Manager can show less than the real figure. Asking the database itself is more reliable.

## Set a limit

```sql
EXEC sp_configure 'show advanced options', 1;
RECONFIGURE;

EXEC sp_configure 'max server memory (MB)', 24576;
RECONFIGURE;
```

This allows SQL Server 24 GB on a 32 GB server. [Microsoft's documentation](https://learn.microsoft.com/en-us/sql/database-engine/configure-windows/server-memory-server-configuration-options) suggests starting at about 75% of the memory that nothing else is using. If a web server or batch jobs run on the same machine, subtract their share first.

Many older posts say to restart the service afterwards. You do not need to. The value takes effect with `RECONFIGURE`, although memory takes a little while to come down if you lowered it.

The unit is megabytes. Type `24` because you were thinking in gigabytes, and SQL Server has almost nothing to work with. It may not even start again.

## When you really are short of memory

If things are still slow with a sensible limit, ask the opposite question.

- Are disk reads always high? The data you need does not fit in memory.
- Is a query reading a whole large table? Fix the index or the query before buying memory.
- Is it slow only right after a restart? The memory is empty. It gets better with use.

Restarting on a schedule because memory looks full does not help. It throws away data that took time to load and forces it all to be read from disk again.

## Other servers behave the same way

`innodb_buffer_pool_size` in MariaDB and the Java heap follow the same idea. Empty memory does no work, so programs use what they can. Before worrying about how much is in use, check how much you allowed.
