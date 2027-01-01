---
title: "How big should a connection pool be? I measured from 1 to 100"
description: "When requests pile up, the first idea is a bigger pool. Running the same work with different pool sizes, throughput stopped growing at two."
category: database
date: 2021-01-01
updated: 2027-01-01
period: half
---

You see `Connection is not available, request timed out`, and the first idea is a bigger pool. Ten was not enough, so make it fifty. Does that help?

## Changing only the pool size

I ran MariaDB on a machine with two CPUs and let 100 threads share 3,000 queries that each use the CPU. I measured each size three times and took the middle value.

| Pool size | Per second | Total time p50 | Total time p95 | Query time p50 |
|---|---|---|---|---|
| 1 | 480 | 206 ms | 220 ms | 2.0 ms |
| 2 | 1,019 | 97 ms | 104 ms | 1.9 ms |
| 4 | 1,060 | 94 ms | 99 ms | 3.7 ms |
| 10 | 1,074 | 92 ms | 100 ms | 9.2 ms |
| 50 | 1,069 | 94 ms | 135 ms | 47.8 ms |
| 100 | 1,059 | 94 ms | 184 ms | 93.6 ms |

Beyond two connections, throughput hardly changes. There are two CPUs, and no more than that can happen at once. With 100 connections, the waiting simply moves from the application into the database. A single query went from 2 ms to 94 ms, and the slower responses (p95) became almost twice as slow.

This is one kind of query on a small machine. Queries that wait for disk will benefit from more connections. Look at the shape and not the exact numbers: there is always a point where a bigger pool stops helping.

## A number to start from

[HikariCP's documentation](https://github.com/brettwooldridge/HikariCP/wiki/About-Pool-Sizing) suggests starting here: the database server's CPU cores times two, plus the number of disks.

```text
(4 core x 2) + 1 = 9
```

Use the database server's cores, not the application's. This is also the total for all your servers. Four application servers with 10 connections each means 40 at the database. If servers are added automatically, calculate for the largest number you might have.

## What to look at before making it bigger

Running out of connections is often a result and not the cause. First find the code that holds on to them.

```java
@Transactional
public void pay(Long orderId) {
    Order order = orderRepository.findById(orderId).orElseThrow();
    PaymentResult result = paymentClient.request(order); // Waits while holding a connection
    order.paid(result.id());
}
```

If the payment company takes three seconds, one connection is stuck for three seconds. With ten connections, ten people paying at once will also freeze your product list. Move calls to the outside out of the transaction.

Using two connections in one request is risky too. `REQUIRES_NEW` opens a second transaction while still holding the first connection. If every thread holds one and waits for another, nobody finishes. The smallest pool that avoids this is `threads x (connections held at once - 1) + 1`. Changing the code to need only one is better than growing the pool.

## Settings

```yaml
spring:
  datasource:
    hikari:
      maximum-pool-size: 10
      connection-timeout: 3000
      max-lifetime: 1740000
```

- `connection-timeout` is 30 seconds by default. No user waits that long. Failing quickly keeps requests from piling up.
- Keep `max-lifetime` shorter than the time after which the database or anything in between closes a connection.

## How to decide

Look at three things together: how many requests are waiting, how long it takes to get a connection, and how busy the database CPU is.

- Many waiting while the database is idle: some code holds connections too long, or the pool really is too small.
- Many waiting while the database is busy: a bigger pool will not help. Fix the queries or spread out the reads.

A pool is also a door that protects the database. Make the door wider and it gets more crowded inside.
