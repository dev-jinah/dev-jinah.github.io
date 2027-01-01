---
title: "Stopping several servers from choosing the same locker"
description: "A conditional UPDATE solves the race when you hand out free resources. Also, why a stored count drifts from reality."
category: database
date: 2023-01-01
updated: 2027-01-01
period: half
---

Suppose every new member gets a free locker. The code is simple: find a free one, assign it, save. With several servers, that order breaks.

```text
server A: number 7 is free → assign 7
server B: number 7 is free → assign 7
```

Both did the right thing, and the result is still wrong.

## Check and change in one statement

Put the value you read into the condition.

```sql
UPDATE locker
   SET used_count = used_count + 1
 WHERE id = ?
   AND used_count = ?
```

If one row changed, the locker is yours. If none did, another server was faster, so move to the next candidate. Reading about ten candidates at once saves extra queries.

If every server starts with the first candidate, they will keep colliding. A random starting point reduces that a lot.

## Skip what is locked

MySQL 8 and MariaDB 10.6 or later can skip rows held by another transaction.

```sql
SELECT id
  FROM locker
 WHERE owner_id IS NULL
 ORDER BY id
 LIMIT 1
   FOR UPDATE SKIP LOCKED
```

Each server gets a different row. Finish the assignment in the same transaction.

Whichever method you choose, add a unique index if a locker may have only one owner. The database will then protect you even if the code is wrong.

## Keep the transaction short

If the same transaction also calls an external API and sends an email, the lock is held the whole time. Commit the assignment first and do the rest afterwards. You then have to decide whether a later failure should undo the assignment or be retried.

In Spring, `REQUIRES_NEW` or a `TransactionTemplate` lets you commit just the assignment. `REQUIRES_NEW` needs a second connection, so the pool can run dry under load.

## A stored count will be wrong one day

To choose quickly, you may keep a count such as `used_count`. Assigning adds one, releasing subtracts one, and moving does both. Miss one place and the number no longer matches. The same happens when someone edits the database by hand.

So write the checking query on the first day.

```sql
SELECT l.id, l.used_count, COUNT(m.id) AS actual
  FROM locker l
  LEFT JOIN member m ON m.locker_id = l.id AND m.deleted_at IS NULL
 GROUP BY l.id, l.used_count
HAVING l.used_count <> COUNT(m.id)
```

Run it daily and send an alert if it returns anything. If you only correct the numbers automatically, you never learn where they go wrong. When you subtract, add the condition `used_count > 0`, and log it when no row changes. The moment it would have gone negative is a good clue.

With little data, the safest choice is not to store the count at all and simply use `COUNT`.
