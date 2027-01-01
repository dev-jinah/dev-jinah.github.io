---
title: "Java Lock 네 가지, 언제 무엇을 쓸까"
description: "synchronized, ReentrantLock, ReentrantReadWriteLock, StampedLock을 비교하고, 2023년 필기에서 잘못 적은 부분을 고친다."
category: java-spring
date: 2023-01-30
updated: 2027-01-01
origin: ["https://it1jina.tistory.com/231", "https://it1jina.tistory.com/233", "https://it1jina.tistory.com/234", "https://it1jina.tistory.com/235"]
---

2023년 1월 30일에 Java의 Lock을 하나씩 정리했다. 그날 글 네 편에는 예제 코드가 있지만, 무엇을 골라야 하는지는 적혀 있지 않다. 이번에는 고르는 기준을 중심으로 묶었다.

## Lock이 필요한 이유

`count++`는 한 줄이지만 세 단계로 실행된다. 값을 읽고, 1을 더하고, 다시 쓴다. 두 스레드가 같은 값을 읽으면 두 번 더해도 1만 늘어난다.

```text
스레드 A: 10을 읽음 → 11을 씀
스레드 B: 10을 읽음 → 11을 씀   (12가 되어야 한다)
```

Lock은 이 세 단계를 한 번에 한 스레드만 실행하게 만든다.

## 먼저 Lock 없이 풀 수 있는지 본다

필기의 예제는 카운터와 Map이었다. 둘 다 이미 만들어진 도구가 있다.

```java
private final AtomicInteger count = new AtomicInteger();
count.incrementAndGet();

private final ConcurrentHashMap<String, Product> cache = new ConcurrentHashMap<>();
cache.computeIfAbsent(code, this::loadProduct);
```

값 하나나 Map 하나를 지키는 일이라면 이쪽이 짧고 실수도 적다. 여러 값을 함께 바꿔야 할 때 Lock을 꺼낸다.

## synchronized

```java
public synchronized void transfer(int amount) {
    balance -= amount;
    pending += amount;
}
```

블록을 벗어나면 저절로 풀린다. 예외가 나도 마찬가지다. 특별한 기능이 필요하지 않다면 이것으로 충분하다.

Java 21의 가상 스레드에서는 `synchronized` 안에서 오래 기다리면 플랫폼 스레드까지 붙잡는 문제가 있었다. JDK 24에서 대부분 해결됐다. Java 21에서 가상 스레드를 쓴다면 이 점을 확인해야 한다.

## ReentrantLock

기다리는 시간을 정하거나, 기다리다가 포기하고 싶을 때 쓴다.

```java
private final ReentrantLock lock = new ReentrantLock();

public boolean tryTransfer(int amount) throws InterruptedException {
    if (!lock.tryLock(500, TimeUnit.MILLISECONDS)) {
        return false;                 // 0.5초 안에 못 얻으면 포기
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

`unlock()`은 반드시 `finally`에 둔다. 빠뜨리면 예외가 난 순간부터 아무도 들어오지 못한다.

Reentrant는 이미 Lock을 가진 스레드가 다시 얻을 수 있다는 뜻이다. 두 번 얻었다면 두 번 풀어야 한다.

## ReentrantReadWriteLock

읽기는 여럿이 함께, 쓰기는 혼자 한다. 읽기가 훨씬 많고 읽는 시간도 어느 정도 길 때 효과가 있다. 짧은 읽기라면 Lock을 관리하는 비용이 더 클 수 있으니 측정해 보고 정한다.

조심할 점이 하나 있다. 읽기 Lock을 가진 채로 쓰기 Lock을 얻으려 하면 영원히 기다린다.

```java
lock.readLock().lock();
lock.writeLock().lock();   // 여기서 멈춘다
```

읽기 Lock을 먼저 풀고 쓰기 Lock을 얻은 다음, 그 사이에 값이 바뀌지 않았는지 다시 확인해야 한다.

## StampedLock

읽을 때 Lock을 걸지 않고 일단 읽은 다음, 그사이 누가 썼는지 확인한다.

```java
double distanceFromOrigin() {
    long stamp = lock.tryOptimisticRead();
    double currentX = x, currentY = y;
    if (!lock.validate(stamp)) {          // 누가 값을 바꿨다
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

필기에는 StampedLock이 `Lock` 인터페이스를 구현하고 API가 간단하다고 적었다. 둘 다 고쳐야 한다.

- `Lock`을 구현하지 않는다. 필요하면 `asReadLock()` 같은 메서드로 변환해서 쓴다.
- 재진입이 안 된다. 쓰기 Lock을 가진 스레드가 다시 얻으려 하면 스스로 멈춘다.
- `validate`를 통과하기 전까지 읽은 값을 믿으면 안 된다.

성능이 정말 문제가 되는 곳에서만 조심해서 쓰는 도구에 가깝다.

## 고르는 순서

| 상황 | 선택 |
| --- | --- |
| 숫자 하나, Map 하나 | `AtomicInteger`, `LongAdder`, `ConcurrentHashMap` |
| 여러 값을 함께 변경 | `synchronized` |
| 기다리는 시간 제한, 중간에 포기 | `ReentrantLock` |
| 읽기가 대부분이고 읽는 시간이 길다 | `ReentrantReadWriteLock` |
| 측정해 보니 읽기 Lock이 병목이다 | `StampedLock` |
| 서버가 여러 대다 | 위의 것으로는 안 된다 |

마지막 줄이 중요하다. 이 Lock들은 모두 JVM 하나 안에서만 통한다. 서버가 두 대라면 두 스레드가 각자의 Lock을 얻고 동시에 실행한다. 그때 쓰는 방법은 [여러 서버에서 스케줄 작업을 한 번만 실행하기](./scheduled-jobs-on-many-servers)에 이어서 적었다.

## 멈췄을 때 확인하기

```bash
jcmd <pid> Thread.print
```

`BLOCKED`나 `WAITING`인 스레드가 무엇을 기다리는지, 그 Lock을 누가 가지고 있는지 볼 수 있다. Lock을 두 개 이상 쓴다면 모든 코드에서 같은 순서로 얻어야 교착 상태를 피할 수 있다.

## 참고 자료

- [Java API: StampedLock](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/locks/StampedLock.html)
- [JEP 491: Synchronize Virtual Threads without Pinning](https://openjdk.org/jeps/491)
