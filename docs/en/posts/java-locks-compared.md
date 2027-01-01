---
title: "Four kinds of Java locks, and how to choose one"
description: "A comparison of synchronized, ReentrantLock, ReentrantReadWriteLock and StampedLock, with corrections to my 2023 notes."
category: java-spring
date: 2023-01-30
updated: 2027-01-01
origin: ["https://it1jina.tistory.com/231", "https://it1jina.tistory.com/233", "https://it1jina.tistory.com/234", "https://it1jina.tistory.com/235"]
---

On 30 January 2023 I wrote four short posts about locks in Java. Each one has sample code, but none of them says which lock to choose. This post puts them together around that question.

## Why we need locks

`count++` is one line, but it runs in three steps: read the value, add one, write it back. If two threads read the same value, two additions only raise it by one.

```text
thread A: reads 10 → writes 11
thread B: reads 10 → writes 11   (it should be 12)
```

A lock lets only one thread at a time go through those steps.

## First, check whether you need one

My examples were a counter and a map. Java already has tools for both.

```java
private final AtomicInteger count = new AtomicInteger();
count.incrementAndGet();

private final ConcurrentHashMap<String, Product> cache = new ConcurrentHashMap<>();
cache.computeIfAbsent(code, this::loadProduct);
```

If you are protecting one value or one map, these are shorter and harder to get wrong. Use a lock when several values must change together.

## synchronized

```java
public synchronized void transfer(int amount) {
    balance -= amount;
    pending += amount;
}
```

The lock is released when the block ends, even if an exception is thrown. If you do not need anything special, this is enough.

With virtual threads in Java 21, waiting for a long time inside `synchronized` also held on to the platform thread underneath. JDK 24 fixed most of these cases. Keep this in mind if you use virtual threads on Java 21.

## ReentrantLock

Use it when you want to limit how long you wait, or give up.

```java
private final ReentrantLock lock = new ReentrantLock();

public boolean tryTransfer(int amount) throws InterruptedException {
    if (!lock.tryLock(500, TimeUnit.MILLISECONDS)) {
        return false;                 // give up after half a second
    }
    try {
        balance -= amount;
        pending += amount;
        return true;
    } finally {
        lock.unlock();
    }
}
```

Always put `unlock()` in `finally`. Without it, one exception is enough to lock everyone out.

Reentrant means that a thread holding the lock can take it again. If it takes the lock twice, it must release it twice.

## ReentrantReadWriteLock

Many threads can read together, but only one can write. It helps when there are far more reads than writes and each read takes some time. For very short reads, managing the lock can cost more than it saves, so measure first.

There is one trap. If you hold the read lock and ask for the write lock, you wait forever.

```java
lock.readLock().lock();
lock.writeLock().lock();   // stuck here
```

Release the read lock first, take the write lock, and then check that the value has not changed in between.

## StampedLock

A thread reads without locking, then checks whether anyone wrote in the meantime.

```java
double distanceFromOrigin() {
    long stamp = lock.tryOptimisticRead();
    double currentX = x, currentY = y;
    if (!lock.validate(stamp)) {          // someone changed it
        stamp = lock.readLock();
        try {
            currentX = x;
            currentY = y;
        } finally {
            lock.unlockRead(stamp);
        }
    }
    return Math.sqrt(currentX * currentX + currentY * currentY);
}
```

My notes say that StampedLock implements the `Lock` interface and has a simple API. Neither is right.

- It does not implement `Lock`. If you need one, methods such as `asReadLock()` give you a view of it.
- It is not reentrant. A thread that holds the write lock and asks for it again will block itself.
- You cannot trust what you read until `validate` succeeds.

I would treat it as a tool for the few places where performance is a proven problem.

## How to choose

| Situation | Choice |
| --- | --- |
| One number or one map | `AtomicInteger`, `LongAdder`, `ConcurrentHashMap` |
| Several values change together | `synchronized` |
| Limited waiting, or giving up | `ReentrantLock` |
| Mostly reads, and each takes a while | `ReentrantReadWriteLock` |
| Measurements show the read lock is the bottleneck | `StampedLock` |
| More than one server | None of the above |

The last row matters. All of these work inside a single JVM. With two servers, each one takes its own lock and both run at the same time. I cover that case in [Running a scheduled job once across several servers](./scheduled-jobs-on-many-servers).

## When something hangs

```bash
jcmd <pid> Thread.print
```

This shows what each `BLOCKED` or `WAITING` thread is waiting for, and who holds the lock. If you use two or more locks, take them in the same order everywhere to avoid a deadlock.

## References

- [Java API: StampedLock](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/locks/StampedLock.html)
- [JEP 491: Synchronize Virtual Threads without Pinning](https://openjdk.org/jeps/491)
