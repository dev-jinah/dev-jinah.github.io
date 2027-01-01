---
title: "Fixing a MariaDB lock wait timeout: from a global lock to row locks"
description: One slow account stopped message sending for every account. How I removed synchronized and locked only the account row.
category: database
date: 2026-07-26
updated: 2027-01-01
featured: true
origin: ["https://velog.io/@jahappy/MariaDB-Lock-Wait-Timeout-%EA%B0%9C%EC%84%A0-%EC%A0%84%EC%97%AD-%EB%8F%99%EA%B8%B0%ED%99%94%EC%97%90%EC%84%9C-%ED%96%89-%EB%8B%A8%EC%9C%84-%EC%9E%A0%EA%B8%88%EC%9C%BC%EB%A1%9C"]
---

Our message sending batch started failing with `Lock wait timeout` while it was deducting prepaid balance and points in MariaDB.

It began with a slow update on a single account, but the damage did not stay there. A global lock in the application made requests for other accounts wait too, and sending slowed down for everyone.

## What went wrong

### Waiting for a row lock

When several transactions update the same account, the database locks that row. If the first transaction does not commit, the others wait. Once they pass the time limit, they fail with this error.

```text
Lock wait timeout exceeded; try restarting transaction
```

### synchronized spread the problem

The method that deducted the balance was `synchronized`.

```java
public synchronized void deductBalance(...) {
    // load the account
    // deduct balance and points
    // save the usage history
}
```

On an instance method, `synchronized` lets one request through at a time for that object. A request waiting for a database lock was still holding the JVM monitor, so requests for other accounts could not even enter the method.

```text
one account waits for a DB row lock
  → the synchronized monitor is held for a long time
  → requests for other accounts cannot enter
  → total throughput drops
```

## The fix

I set four goals.

1. Process different accounts in parallel.
2. Process requests for the same account in order.
3. Keep this true when the application runs on several instances.
4. Record enough detail to find the transaction that holds the lock.

### Lock only the account row

I removed `synchronized`. Each transaction now locks its account row first with `FOR UPDATE`.

```sql
SELECT account_id, balance
FROM account
WHERE account_id = ?
FOR UPDATE;
```

```java
@Transactional
public void deductBalance(Long accountId, BigDecimal amount) {
    Account account = accountMapper.selectAccountForUpdate(accountId);
    validateBalance(account, amount);

    accountMapper.updateBalance(accountId, amount);
    usageHistoryMapper.insertHistory(accountId, amount);
}
```

Only requests for the same account wait for each other.

```text
account A, request 1 ── lock ── deduct ── commit
account A, request 2 ── wait ──────────── run
account B, request 1 ── lock another row ── run at the same time
```

A row lock does not belong to a JVM, so the database controls concurrency even with several instances.

### Lock in the same order everywhere

Refunds, extra charges and point expiry also change the balance. If each of them locks rows in a different order, they can deadlock.

```text
transaction 1: account row → history
transaction 2: history → account row
```

Every path that changes a balance now locks the account row first. Changing only some of them would leave the same deadlock possible with the rest.

### Log how long a lock takes

To see waits growing before they turn into errors, I log a warning when getting the lock takes longer than a threshold.

```java
long start = System.nanoTime();
Account account = accountMapper.selectAccountForUpdate(accountId);
long waitMillis = TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - start);

if (waitMillis >= LOCK_WAIT_WARNING_MILLIS) {
    log.warn("Account row lock wait detected. waitMillis={}", waitMillis);
}
```

When a timeout or deadlock does happen, the application collects the waiting transaction, the blocking transaction, their start times and the waiting query. This runs on a separate thread with a short query timeout, and a failure in the diagnosis never reaches the business logic.

## Before and after

| | Before | After |
| --- | --- | --- |
| Lock scope | Whole method (JVM) | Account row (DB) |
| Same account | In order | In order |
| Different accounts | Wait together | Run in parallel |
| Several instances | Each JVM on its own | Controlled by the DB |
| Incident analysis | Only the timeout | Also the blocking transaction |

## Added in 2027

Reading this again, I found a few things the first version missed.

**Read the balance in the locking query.** The first version locked the row with `FOR UPDATE` and then read the balance with a plain `SELECT`. Under the default `REPEATABLE READ` level, if the transaction ran any other read earlier, that plain `SELECT` may return a snapshot from before the lock. Reading the balance in the locking query, as shown above, avoids this.

**Roll back the whole transaction on a timeout.** By default, InnoDB rolls back only the last statement when a lock wait times out (`innodb_rollback_on_timeout=OFF`). If the code catches the exception and continues, the earlier changes can still be committed. Spring's `@Transactional` rolls everything back when a runtime exception leaves the method, so do not swallow it on the way.

**Set the wait time per query.** MariaDB supports `SELECT ... FOR UPDATE WAIT 3` and `NOWAIT`. This path can fail fast without changing the global `innodb_lock_wait_timeout`.

**Index the column in the condition.** InnoDB locks the index records it scans, not only the rows that match. Without an index, a row lock behaves much like a lock on the whole table.

## What I tested

- Several deductions for the same account at once
- Requests for different accounts at once
- A deduction and a refund at the same time
- Balance and history rolling back together when a transaction fails

In a concurrency test, the absence of errors is not enough. The final balance must also match the history.

## References

- [MariaDB: WAIT and NOWAIT](https://mariadb.com/kb/en/wait-and-nowait/)
- [MariaDB: InnoDB Lock Modes](https://mariadb.com/kb/en/innodb-lock-modes/)
- [MySQL: Locks Set by Different SQL Statements in InnoDB](https://dev.mysql.com/doc/en/innodb-locks-set.html)
