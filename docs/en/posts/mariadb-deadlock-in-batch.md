---
title: "Analysing a MariaDB deadlock in a batch job"
description: "A deadlock during INSERT ... SELECT. What the logs could prove, what they could not, and how to recover safely."
category: database
date: 2026-07-25
featured: true
origin: ["https://velog.io/@jahappy/%EB%B0%B0%EC%B9%98-%EC%B2%98%EB%A6%AC-%EC%A4%91-%EB%B0%9C%EC%83%9D%ED%95%9C-MariaDB-Deadlock-%EB%B6%84%EC%84%9D%EA%B3%BC-%EA%B0%9C%EC%84%A0-%EB%B0%A9%EB%B2%95"]
---

Some data was not processed while a batch job was moving results into a log table. The application log had this Spring exception.

```text
org.springframework.dao.DeadlockLoserDataAccessException
```

The underlying error from the database was this.

```text
java.sql.SQLTransactionRollbackException:
Deadlock found when trying to get lock;
try restarting transaction
```

This post covers where the failure happened, what could have caused it, and how to make the job recover.

## What is a deadlock?

Two or more transactions each hold a lock that another one needs, so none of them can continue.

```text
Transaction A: holds a lock on table A, waits for table B
Transaction B: holds a lock on table B, waits for table A
```

InnoDB detects this cycle and rolls back one of the transactions. Spring then converts the database error into one of its data access exceptions.

## Where it happened

The stack trace pointed to the SQL that loads results into the log table. It was an `INSERT ... SELECT`.

```sql
INSERT INTO result_log (...)
SELECT ...
FROM processing_target
WHERE request_key = ?;
```

The log proved three things.

1. The exception happened while loading the result log.
2. The running statement was `INSERT ... SELECT`.
3. MariaDB detected a deadlock and rolled back this transaction.

It did not prove that this statement was the only cause. A deadlock comes from several transactions and the order in which they take locks.

## What to check with INSERT ... SELECT

This statement reads one table and writes another, so look at other transactions that touch either of them. An `UPDATE` or `DELETE` on `processing_target` running at the same moment is a good candidate.

A cycle like this is possible:

```text
Transaction A
→ holds a lock on the source table
→ waits for the log table

Transaction B
→ holds a lock on the log table
→ waits for the source table
```

Using `INSERT ... SELECT` does not cause a deadlock by itself. It depends on how many transactions run together, the order of their SQL, the rows they touch, the indexes, the isolation level and how long each transaction stays open.

## Check the indexes

Without a suitable index on `request_key`, the database may scan and lock many more rows than it needs.

```sql
SHOW INDEX FROM processing_target;

EXPLAIN
SELECT ...
FROM processing_target
WHERE request_key = ?;
```

Having an index is not enough. Confirm that the execution plan uses it, and that the column order of a composite index fits the query.

## Was it a gap lock?

Under `REPEATABLE READ`, InnoDB can use record locks, gap locks or next-key locks. A gap lock covers the space between index records, so transactions working on different rows can still block each other.

It is tempting to blame the gap lock, but the application log cannot confirm it. For that you need the database's own record.

```sql
SHOW ENGINE INNODB STATUS;
```

The `LATEST DETECTED DEADLOCK` section shows the transactions involved, the SQL they were running, the locks they held, the locks they were waiting for, and which one was rolled back.

## Why synchronized is not enough

`synchronized` limits a method to one thread inside one JVM. If the application runs on several instances, each has its own JVM and its own lock, so the same job can still run twice.

To prevent that, use something all instances share: a lock in the database or Redis, a scheduler lock library, a job status table, or a single scheduler instance. Choose the scope with care. One lock for the whole batch also blocks work that could safely run in parallel.

## Improvements

### 1. Log enough to trace the failure

```java
log.error(
    "Failed to load result log. requestKey={}, targetCount={}, retryCount={}",
    requestKey, targetCount, retryCount, exception
);
```

Record the request, the step, the number of items, the retry count and the final result. Do not log personal data.

### 2. Handle errors inside the reactive chain

An exception raised after `subscribe()` returns is not caught by a surrounding `try-catch`.

```java
// May miss errors that happen later
try {
    publisher.subscribe();
} catch (Exception e) {
    log.error("Failed", e);
}
```

Return the `Mono` and let the caller decide how to handle completion, failure and retries.

```java
public Mono<Void> processResult() {
    return executeProcess()
        .doOnError(this::saveErrorLog);
}
```

### 3. Retry, in a new transaction

A deadlock is often temporary, and running the work again may succeed. The retry must start a new transaction, so I keep the retry and the transaction in separate beans.

```java
@Service
@RequiredArgsConstructor
public class ResultRetryService {

    private final ResultTransactionService transactionService;

    @Retryable(
        retryFor = PessimisticLockingFailureException.class,
        maxAttempts = 3,
        backoff = @Backoff(delay = 200, multiplier = 2)
    )
    public void process(String requestKey) {
        transactionService.processInTransaction(requestKey);
    }
}
```

```java
@Service
@RequiredArgsConstructor
public class ResultTransactionService {

    private final ResultMapper resultMapper;

    @Transactional
    public void processInTransaction(String requestKey) {
        resultMapper.insertResultLog(requestKey);
        resultMapper.updateResult(requestKey);
        resultMapper.deleteProcessedData(requestKey);
    }
}
```

Calling a method on `this` can bypass the Spring proxy, and then neither annotation works. Separate beans avoid that. The backoff keeps jobs from retrying at the same instant and colliding again.

::: info Spring 6 and later
`DeadlockLoserDataAccessException` has been deprecated since Spring 6.0.3. The example above catches its parent, `PessimisticLockingFailureException`.
:::

Retry only errors that can go away, such as deadlocks and lock timeouts. Retrying a syntax error or a constraint violation will not help.

### 4. Make sure a retry is safe

Running the same work twice must give the same result. Sending a message, deducting money or writing a log row can all be duplicated.

A rollback does not cancel a call to an external system, so keep only database work in the transaction you retry. Unique keys, a status check before processing, a transactional outbox and idempotency keys all help.

### 5. Keep transactions short

```text
call the external API
→ transform the data

start transaction
→ insert the log
→ update the source
→ commit
```

The shorter the transaction, the less time it holds its locks.

### 6. Use tables in the same order

If one path goes from the source table to the log table and another goes the other way, they can deadlock. Check every batch and API that uses these tables, not only the method that failed.

### 7. Consider READ COMMITTED

Lowering the isolation level for this one transaction may reduce lock contention, but repeated reads can then return different data. Test it on the affected transaction before changing anything wider.

## Summary

The log could confirm where the deadlock happened and that the transaction was rolled back. It could not confirm which index, lock type or other transaction was involved.

A retry recovers from a deadlock but does not remove the cause. A reliable batch job needs both: safe recovery, and a lock order that makes deadlocks less likely.
