---
title: "When MariaDB temporary tables move to disk"
description: "A batch query slowed down because its temporary tables no longer fitted in memory. How to check and what to change."
category: database
date: 2026-01-16
origin: ["https://velog.io/@jahappy/%EB%8C%80%EB%9F%89-%EB%8D%B0%EC%9D%B4%ED%84%B0-%EC%B2%98%EB%A6%AC%EC%9D%98-%EB%B3%B5%EB%B3%91-MariaDB-%EC%9E%84%EC%8B%9C-%ED%85%8C%EC%9D%B4%EB%B8%94-%EC%B5%9C%EC%A0%81%ED%99%94"]
---

A Spring Batch job processing hundreds of thousands of rows became very slow at one point. The query used several joins and a `GROUP BY`, and MariaDB was creating internal temporary tables for it.

While those tables fit in memory, everything is fast. Once they are too large, they move to disk and I/O becomes the bottleneck.

## Memory first, then disk

1. MariaDB creates the temporary table in memory, using the `MEMORY` engine.
2. If it grows past a limit, MariaDB converts it to an on-disk table.

Batch jobs sort and group a lot of data, so they reach that limit easily.

## The two settings that matter

`tmp_table_size` and `max_heap_table_size` set the limit together. MariaDB uses **the smaller of the two**, so change both.

```sql
SET GLOBAL tmp_table_size = 268435456;      -- 256 MB
SET GLOBAL max_heap_table_size = 268435456; -- 256 MB
```

The default is usually 16 MB, which is small for a large batch. Somewhere between 64 MB and 256 MB is a reasonable range to test, depending on how much memory the server has.

## Check that it helped

```sql
SHOW GLOBAL STATUS LIKE 'Created_tmp%';
```

- `Created_tmp_tables` is the number of temporary tables created.
- `Created_tmp_disk_tables` is how many of them went to disk.

If the second number keeps rising, the limit may still be too low. It can also mean that the query reads `TEXT` or `BLOB` columns, which the `MEMORY` engine does not support.

## Do not raise it too far

Each connection can use this memory, and a single query may create more than one temporary table.

```text
rough minimum = max_connections × tmp_table_size
```

If an API server with many connections shares the database, a large value could use up the server's memory, and the operating system may kill the database process.

It is safer to change the value only in the session that runs the batch, or to give the batch its own connection pool.

## Look at the query too

More memory can hide a slow query for a while. Start with the execution plan. If it shows `Using temporary; Using filesort`, an index may remove the need for the temporary table. Change these settings when a large aggregation still needs one after that.
