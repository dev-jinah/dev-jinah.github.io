---
title: "Distributed locks in Spring Boot with Redisson"
description: "A lock built on Redis Pub/Sub, why it has to wrap the transaction, and what happens when the lease is too short."
category: java-spring
date: 2026-01-21
origin: ["https://velog.io/@jahappy/Spring-Boot%EC%97%90%EC%84%9C-Redisson%EC%9C%BC%EB%A1%9C-%EB%B6%84%EC%82%B0-%EB%9D%BD-%EA%B5%AC%ED%98%84%ED%95%98%EA%B8%B0"]
---

In [an earlier post](./etcd-vs-redis) I compared etcd and Redis. This one uses Redis for a common problem in distributed systems: making sure only one server changes the same data at a time.

## Why Redisson?

Lettuce is the default Redis client in Spring Boot, and it is a good one. For locks, though, Redisson saves a lot of work.

- **With Lettuce**, you usually write the lock yourself with `SETNX` and keep asking Redis until it is free. This is a spin lock, and it puts constant load on Redis.
- **Redisson** uses Pub/Sub. A waiting client is notified when the lock is released and then tries again, which means far fewer requests.

Redisson also lets you set how long to wait for the lock and how long to hold it.

## Setup

```text
implementation 'org.redisson:redisson-spring-boot-starter:3.23.2'
```

```java
@Configuration
public class RedissonConfig {
    @Value("${spring.data.redis.host}")
    private String redisHost;

    @Value("${spring.data.redis.port}")
    private int redisPort;

    @Bean
    public RedissonClient redissonClient() {
        Config config = new Config();
        config.useSingleServer().setAddress("redis://" + redisHost + ":" + redisPort);
        return Redisson.create(config);
    }
}
```

## Using the lock

Reducing stock is a typical case.

```java
@Service
@RequiredArgsConstructor
@Slf4j
public class StockService {

    private final RedissonClient redissonClient;
    private final StockRepository stockRepository;

    public void decreaseStock(Long id, Long quantity) {
        // 1. Name the lock after the item it protects
        RLock lock = redissonClient.getLock("stock_lock:" + id);

        try {
            // 2. Wait up to 10 seconds, hold for up to 1 second
            boolean available = lock.tryLock(10, 1, TimeUnit.SECONDS);

            if (!available) {
                log.warn("Could not get the lock: {}", id);
                return;
            }

            // 3. Do the work
            Stock stock = stockRepository.findById(id).orElseThrow();
            stock.decrease(quantity);
            stockRepository.save(stock);

        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } finally {
            // 4. Release it only if this thread still holds it
            if (lock.isHeldByCurrentThread()) {
                lock.unlock();
            }
        }
    }
}
```

## The lock must wrap the transaction

A common mistake is to take the lock inside a `@Transactional` method.

The lock is then released before the transaction commits. In that gap, another thread can get the lock and read the old value.

The order should be this.

```text
get the lock
→ start the transaction
→ do the work
→ commit
→ release the lock
```

Put the lock in an outer method or an AOP aspect, and the transaction in a separate bean that it calls.

## Choose the lease time carefully

If the work takes longer than `leaseTime`, the lock is released while the work is still running. One second in the example assumes a very short update.

When you cannot predict the duration, leave `leaseTime` out. Redisson's watchdog then keeps extending the lock until the work is done.

Redisson makes a distributed lock look almost as simple as `synchronized`. The details around it, especially the commit order and the lease time, still decide whether it is safe.
