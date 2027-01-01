---
title: "Should READ UNCOMMITTED be a habit?"
description: "Many procedures start with this line so that reads never wait. What you give up for it, and what to use in its place."
category: database
date: 2019-07-01
updated: 2027-01-01
period: half
---

Open a few SQL Server procedures and many of them start with this setting. When you write a new one, it is easy to copy it along with the rest of the template.

```sql
SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED;

SELECT COUNT(*) FROM orders;

-- The same thing as a table hint
SELECT COUNT(*) FROM orders WITH (NOLOCK);
```

Normally, reading a row that someone is changing means waiting for them to finish. With this setting you read it straight away, so screens freeze less often.

## You read values that were never saved

Say an order is being saved, and then it is cancelled because stock ran out. Anyone reading in between sees an order that never existed. Most people know this much, and often accept it: these are only statistics, so a small error is fine.

## You can also miss rows that were saved long ago

There is a less familiar problem. [An article by a Microsoft engineer](https://learn.microsoft.com/en-us/archive/blogs/sqlcat/previously-committed-rows-might-be-missed-if-nolock-hint-is-used) shows that rows committed long before can be missing from the result. In principle, a row can also be counted twice.

While you are reading, another session adds rows, a page splits in two, and some rows move. If a row moves to a place you have already passed, you miss it. If it moves ahead of you, you read it again. The total you get is not slightly out of date. It is a total that was never true at any moment.

Do not use this for amounts, settlements or stock, where the number has to be right. It is even more dangerous in a procedure that reads a value and then saves something based on it.

## What to use in its place

```sql
ALTER DATABASE shop
SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE;
```

With this option on, readers see the last saved value from before the change began. They do not wait, and they do not see unsaved data. Your code stays the same, with one exception: a procedure that still says `READ UNCOMMITTED` keeps its old behavior, so remove that line too.

It is not free. Old versions are kept in `tempdb`, which costs space and work. The command above also cancels work in progress, so run it at a quiet time. Check whether any code relies on readers being made to wait.

InnoDB in MariaDB works this way from the start. A plain `SELECT` does not wait for rows being changed. If this setting came along when a procedure was ported from SQL Server, it brought the risk and no benefit.

## Ask before you add it

- Are your reads really waiting? If the cause is a missing index, this will not help.
- Is a transaction being left open too long? Shorten the one that causes the wait first.
- If the number is wrong, will anyone notice?

It is useful when a person is looking into a live problem by hand. I would not make it the default in every procedure.
