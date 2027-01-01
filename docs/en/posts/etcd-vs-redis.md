---
title: "Choosing between etcd and Redis"
description: "Both store keys and values, but they are built for different jobs. How I decide which one to use."
category: infra
date: 2026-01-20
origin: ["https://velog.io/@jahappy/Backend-%EB%B6%84%EC%82%B0-%EC%A0%80%EC%9E%A5%EC%86%8C-%EC%84%A0%ED%83%9D-%EA%B0%80%EC%9D%B4%EB%93%9C-etcd-vs-Redis-%EC%84%B1%EB%8A%A5%EA%B3%BC-%EC%9D%BC%EA%B4%80%EC%84%B1-%EC%82%AC%EC%9D%B4%EC%9D%98-%EC%84%A0%ED%83%9D"]
---

At some point, many systems need a key-value store. I once wrote about using `etcd` from Java. After working on more projects, I found that Redis was often the better fit.

They look similar, but they were designed with opposite priorities.

## The main differences

| | etcd | Redis |
| --- | --- | --- |
| Main goal | Strong consistency | Speed |
| Data model | Flat keys, with range reads by prefix (v3) | Hashes, sets, lists, sorted sets and more |
| Storage | Memory and disk, agreed through Raft | Memory |
| Suited to | Small, critical data | Large numbers of fast reads and writes |

## Why Redis suited us better

### Speed

Every write to etcd has to be agreed by a majority of the nodes and written to disk. That protects the data, but it limits how many writes it can handle.

Redis works in memory, so it responds much faster. For caching or real-time features, that difference matters.

### Data structures

etcd stores simple values. Redis offers structures that save a lot of application code.

- **Sorted sets** for rankings and timelines
- **Hashes** for objects with many fields, such as user profiles
- **Lists and streams** for queues and event logs

## Redis clients for Java

- **Lettuce** is an asynchronous client built on Netty, and the default in Spring Boot.
- **Redisson** offers familiar Java interfaces such as `Map`, `Lock` and `Queue`, backed by Redis. It is handy for distributed locks.

```java
RLock lock = redisson.getLock("orderLock");
try {
    // Wait up to 10 seconds, hold for up to 1 second
    if (lock.tryLock(10, 1, TimeUnit.SECONDS)) {
        // do the work
    }
} catch (InterruptedException e) {
    Thread.currentThread().interrupt();
} finally {
    if (lock.isHeldByCurrentThread()) {
        lock.unlock();
    }
}
```

I wrote more about this in [Distributed locks in Spring Boot with Redisson](./redisson-distributed-lock).

## How I choose

- **etcd** when the data is small and must not be wrong, such as configuration or leader election.
- **Redis** when speed and flexible data structures matter most, such as sessions, caching and rankings.

Start with what would hurt more: a slow answer or a wrong one.
