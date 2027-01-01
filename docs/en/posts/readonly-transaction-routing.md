---
title: "Why a working API suddenly returned 500 errors"
description: "After we added a read replica, queries without readOnly all went to the primary and used up its connections."
category: database
date: 2026-01-30
origin: ["https://velog.io/@jahappy/%EC%A0%95%EC%83%81-%EB%8F%99%EC%9E%91%ED%95%98%EB%8D%98-API%EA%B0%80-%EA%B0%91%EC%9E%90%EA%B8%B0-500-%EC%97%90%EB%9F%AC%EA%B0%80-%EB%B0%9C%EC%83%9D%ED%95%9C-%EC%9D%B4%EC%9C%A0"]
---

An API in our development environment started returning 500 errors, although nobody had changed its code. On my machine the same call worked.

```json
{
  "errorCode": "0001",
  "errorMessage": "An error occurred while running the query."
}
```

While looking into it, I added `@Transactional(readOnly = true)` to the query method. The error went away at once. This post explains why.

## Two different environments

| | Local | Development server |
| --- | --- | --- |
| Database | One | Primary and read replica |
| Routing | None | `AbstractRoutingDataSource` |
| Result | Works | 500 errors after a while |

## How queries were routed

The application chose a database based on the transaction's `readOnly` flag.

```java
@Override
protected Object determineCurrentLookupKey() {
    String domain = getDomainKey();
    if (TransactionSynchronizationManager.isCurrentTransactionReadOnly()) {
        return domain + "SlaveDS";   // read replica
    } else {
        return domain + "MasterDS";  // primary
    }
}
```

A method without `readOnly = true` always goes to the primary, even if it only reads.

```text
query method with no readOnly
→ routed to the primary
→ cannot get a connection
→ 500 error
```

## The root cause

At first I suspected permissions or the network. But the API had worked and then began to fail over time, which pointed to something running out.

- The database had recently been split into a primary and a replica.
- Query methods did not have `readOnly = true`.
- All read traffic went to the primary.
- Its connection pool was gradually used up.
- New requests could not get a connection and failed.

Once I added `readOnly = true`, reads moved to the replica and the errors stopped.

## The annotation was not the whole answer

It would be easy to conclude that `readOnly = true` fixed the bug. What it did was send the traffic where it belonged. The underlying problem was too much read traffic on the primary, and a pool that had no room for it. If the pool runs out again, the size of the pool and the length of each transaction still need checking.

## What I do now

- Put `@Transactional(readOnly = true)` on every method that only reads.
- Remember that, with a replica, a transaction setting may also decide which database is used.
- When an error says only "query failed", check whether the query ran at all. The failure may have happened while waiting for a connection.

Nothing in our code had changed. The infrastructure had, and the code depended on it in a way nobody had noticed.
