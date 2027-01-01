---
title: "Is a thread dump full of WAITING a sign of trouble?"
description: "Many stopped threads are not a problem in themselves. How to tell normal waiting from being stuck, and how names show who is working."
category: java-spring
date: 2025-07-01
updated: 2027-01-01
period: half
---

The server is slow, so you take a thread dump. There are hundreds of threads and most of them are standing still. It looks as if you have found the problem, but a healthy server looks almost the same.

## Take three, not one

```bash
for i in 1 2 3; do
  jcmd <pid> Thread.print > dump-$i.txt
  sleep 10
done

grep -hoE 'java.lang.Thread.State: \w+' dump-1.txt | sort | uniq -c
```

A dump is a photograph. From one picture you cannot tell a short pause from being stuck. Take three, ten seconds apart, and see whether the same thread is on the same line.

## Look at where it waits, not only at the state

I made a small program with four situations.

**A thread resting because there is no work.** This is normal.

```text
"batch-worker" #18 ... waiting on condition
   java.lang.Thread.State: WAITING (parking)
	at jdk.internal.misc.Unsafe.park(Native Method)
	- parking to wait for <0x...> (a ...AbstractQueuedSynchronizer$ConditionObject)
```

Threads in a pool wait like this until work arrives. Any number of them is fine.

**A thread waiting for a lock.** Look into this one.

```text
"order-0" #20 ... waiting for monitor entry
   java.lang.Thread.State: BLOCKED (on object monitor)
	at OrderService.lambda$0(OrderService.java:6)
	- waiting to lock <0x...> (a java.lang.Object)
```

Search the dump for the address after `waiting to lock`, and the thread holding it shows `locked <same address>`. The place to fix is the holder, not the one waiting. In my test, a single thread that slept while holding the lock was blocking three others.

**A thread using the CPU.** Its state is `RUNNABLE`.

```text
"busy" #23 ... cpu=3195.52ms elapsed=3.22s
```

Since Java 11, a dump shows how much CPU time each thread has used. This one has been alive for 3.22 seconds and used 3.19 of them, so it is calculating without a break. Across your three dumps, look for the thread whose number keeps growing quickly.

**A thread waiting for an answer.** This can be `RUNNABLE` too. If it is reading from the network, a name such as `socketRead` or `poll` is at the top. It looks busy but uses no CPU. If many threads are waiting for the same outside address, the slow part is outside.

## The order to read in

1. See whether a deadlock is reported at the end of the dump.
2. Count how many request threads are working.
3. Check whether they are gathered on the same line.
4. If they are, find out whether that line is a lock, a connection pool or an outside call.

If every request thread is waiting in `getConnection`, you have a connection problem and not a thread problem.

## Names are clues

The first thing you see in a log or a dump is the thread's name.

| Name | What it does |
|---|---|
| `http-nio-8080-exec-3` | A request received by Tomcat |
| `HikariPool-1 housekeeper` | Looks after the connection pool |
| `pool-2-thread-1`, `Executor-4` | A pool nobody named. Who knows? |

The third is the problem. When `Executor-4` appears in a log, you have to search the code to learn whether it is a batch job or the code that issues coupons. Name the pool when you create it, and that time is saved.

```java
@Bean
ThreadPoolTaskExecutor couponExecutor() {
    ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
    executor.setCorePoolSize(4);
    executor.setThreadNamePrefix("coupon-");
    return executor;
}
```

Names also answer the question "We set ten threads, so why do I see only three in the log?" The pool size is a limit. With three pieces of work, only three appear. If other names are mixed in, you were counting two different pools as one.

## Read the GC log as well

A short GC every ten seconds is not a problem in itself. Look at how many milliseconds each one takes, and whether the memory left after a full GC keeps growing. If both are fine, the slowness comes from somewhere else.

A dump can contain request data or addresses. Check it before you send or upload it anywhere.
