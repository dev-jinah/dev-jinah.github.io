---
title: "Running a scheduled job once across several servers"
description: "Add a second server and your batch runs twice. From Timer to @Scheduled to ShedLock, and why the lock in my old notes was not enough."
category: batch-messaging
date: 2023-02-02
updated: 2027-01-01
origin: ["https://it1jina.tistory.com/237", "https://it1jina.tistory.com/238", "https://it1jina.tistory.com/239", "https://it1jina.tistory.com/242"]
---

Over three days from the end of January 2023, I wrote about scheduling and locks. Read together, the four posts lead to one question. How do you make a scheduled job run exactly when it should, and only once?

## What Java gives you

`Timer` runs every task on a single thread. If one task throws an exception, the others stop too. Use `ScheduledExecutorService` instead.

```java
ScheduledExecutorService executor = Executors.newScheduledThreadPool(1);

executor.scheduleAtFixedRate(() -> {
    try {
        sendPendingMessages();
    } catch (Exception e) {
        log.error("Scheduled job failed", e);   // without this, it never runs again
    }
}, 0, 1, TimeUnit.SECONDS);
```

My notes did not have the `try` and `catch`. If a task registered this way throws an exception once, it never runs again. Nothing tells you, so it can take a while to notice.

## @Scheduled in Spring

Add `@EnableScheduling` to a configuration class, then write the timing on a method.

| Setting | Meaning |
| --- | --- |
| `fixedRate = 5000` | Start again five seconds after the last start |
| `fixedDelay = 5000` | Start again five seconds after the last finish |
| `cron = "0 0 3 * * *"` | Every day at 3 a.m. |

With cron, write the time zone too. If the server runs on UTC, 3 a.m. there is noon in Korea.

```java
@Scheduled(cron = "0 0 3 * * *", zone = "Asia/Seoul")
```

My notes say that "several jobs can run at the same time by default." It is closer to the opposite. The default scheduler in Spring Boot has one thread, so a slow job delays all the others.

```yaml
spring:
  task:
    scheduling:
      pool:
        size: 4
```

Virtual threads change this again. With them enabled, the pool settings are ignored, and a `fixedRate` or `cron` job can start before its previous run has finished.

## Why my old example was not enough

In 2023 I tried to solve it like this.

```java
@Scheduled(fixedRate = 5000)
@Synchronized("lockName")
public void scheduleTaskWithLock() { ... }
```

`@Synchronized` comes from Lombok, not Spring. It becomes a `synchronized` block, and you have to declare the field with that name yourself. More importantly, it works inside one JVM. With two servers, both of them run the job. If the job sends messages, customers get the same message twice.

## Only once across servers

Another post from the same week lists many options: a database table, ZooKeeper, Consul, Hazelcast, even message queues. If your service already has a database, that is the simplest place to start.

The steps in my notes have a gap, though. They say to look in the table and save a lock if there is none. If two servers look at the same moment, both see nothing. The check and the save must be a single statement.

```sql
UPDATE job_lock
   SET locked_until = NOW() + INTERVAL 10 MINUTE, locked_by = 'server-1'
 WHERE name = 'send-messages' AND locked_until < NOW();
-- one row changed: run the job. none: skip it
```

The expiry time is essential. If the server holding the lock dies, nobody is left to release it.

## ShedLock

ShedLock is a library that does this for you.

```sql
CREATE TABLE shedlock (
    name       VARCHAR(64)  NOT NULL PRIMARY KEY,
    lock_until TIMESTAMP(3) NOT NULL,
    locked_at  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    locked_by  VARCHAR(255) NOT NULL
);
```

```java
@Configuration
@EnableScheduling
@EnableSchedulerLock(defaultLockAtMostFor = "10m")
public class SchedulerConfig {

    @Bean
    public LockProvider lockProvider(DataSource dataSource) {
        return new JdbcTemplateLockProvider(
            JdbcTemplateLockProvider.Configuration.builder()
                .withJdbcTemplate(new JdbcTemplate(dataSource))
                .usingDbTime()      // use the database clock, not each server's
                .build());
    }
}
```

```java
@Scheduled(cron = "0 */5 * * * *", zone = "Asia/Seoul")
@SchedulerLock(name = "send-messages", lockAtMostFor = "4m", lockAtLeastFor = "30s")
public void sendMessages() { ... }
```

- `lockAtMostFor` is when the lock expires if the server dies. If the job takes longer than this, another server may start it, so leave plenty of room.
- `lockAtLeastFor` keeps the lock for a while even if the job finishes quickly. It prevents a second run when the servers' clocks are slightly apart.

A server that does not get the lock does not wait. It simply skips that run.

## When to use something else

| Option | Good for |
| --- | --- |
| Database, ShedLock | You have a database and jobs run every few minutes |
| Redis, [Redisson](./redisson-distributed-lock) | You have Redis and need to lock per request |
| ZooKeeper, etcd, Consul | You already run one and need leader election |
| Quartz cluster | Jobs are added at runtime and you need their history |
| Kubernetes CronJob, EventBridge Scheduler | You want jobs out of your web servers |

The Hazelcast `getLock()` call in my notes was removed in version 4.0. Its replacement, `FencedLock`, is no longer part of the open source edition as of 5.5, so check the licence before you adopt it.

## Do not rely on the lock alone

A job can still run twice. A server may pause for a long garbage collection and come back after its lock has expired. Sometimes a person simply runs the batch again.

So make the job safe to run twice.

```sql
CREATE UNIQUE INDEX uk_send ON message_log (campaign_id, customer_id);
```

Write to this table before sending, and skip the message if the row already exists. The lock makes overlaps rare. The unique key is what actually stops the duplicate.

## References

- [ShedLock](https://github.com/lukas-krecan/ShedLock)
- [Spring Boot: Task Execution and Scheduling](https://docs.spring.io/spring-boot/reference/features/task-execution-and-scheduling.html)
- [Hazelcast: FencedLock](https://docs.hazelcast.com/hazelcast/5.5/data-structures/fencedlock)
