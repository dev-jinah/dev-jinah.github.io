---
title: "One job stopped every schedule: another look at the Quartz thread pool"
description: "Where to look when jobs that run every minute all stop. This also corrects a mistake in an older post of mine."
category: batch-messaging
date: 2026-01-16
updated: 2027-01-01
origin: ["https://velog.io/@jahappy/Quartz-%EC%8A%A4%EB%A0%88%EB%93%9C-%ED%92%80-%EA%B3%A0%EA%B0%88-%ED%98%84%EC%83%81-%EB%B0%A9%EC%A7%80-%EB%B0%8F-Batch-%EA%B5%AC%EC%A1%B0-%EA%B0%9C%EC%84%A0"]
---

Jobs that should run every minute suddenly stop, all of them. There is no error and the server is alive. This is what it looks like when every Quartz worker thread is stuck somewhere.

## A correction first

My older post on this subject had a wrong explanation. I wrote that a `StatefulJob` keeps hold of a thread while it waits for the previous run to finish.

It does not. With `StatefulJob`, or today's `@DisallowConcurrentExecution`, the trigger stays in the `BLOCKED` state until the previous run ends, and no thread is used. The setting actually prevents one slow job from taking every thread.

I also wrote that the default `misfireThreshold` is two seconds. It is 60 seconds.

If you get the cause wrong, you fix it by removing a safeguard. That is why I corrected the post and did not delete it.

## So what does hold the threads?

- A job takes longer than its interval and is allowed to overlap. Start one every minute that takes ten minutes, and ten run at once. The default is ten threads, so the pool is full.
- Several long jobs start at the same time. This is common when everything is scheduled on the hour.
- A job never ends. It waits for an outside answer or a lock with no time limit.

It is easy to miss that the rule against overlapping applies to each `JobDetail` and not to the job class. If you create one `JobDetail` per customer from the same class, that many can run together.

## How to confirm it

Take a thread dump and see where the Quartz workers are standing. If they are all on the same line, you have found it. If Quartz stores its state in a database, count the triggers by state as well.

```sql
SELECT trigger_state, COUNT(*)
FROM QRTZ_TRIGGERS
GROUP BY trigger_state;
```

`BLOCKED` means that the previous run has not finished. `WAITING` with a next run time already in the past means that no thread is free or the scheduler has stopped.

## What to fix, in order

**Set time limits.** Every outside call, query and lock needs an end. If even one job can run forever, everything else only buys you time.

**Do not let runs overlap.**

```java
@DisallowConcurrentExecution
public class ReportJob extends QuartzJobBean {

    @Override
    protected void executeInternal(JobExecutionContext context) {
        reportService.createDailyReport(Duration.ofMinutes(5));
    }
}
```

**Separate the heavy work.** If a long daily report and a delivery check that runs every minute share threads, the report blocks the check. Use two schedulers, each with its own threads.

```properties
# heavy.properties
org.quartz.scheduler.instanceName = heavy
org.quartz.threadPool.threadCount = 2

# light.properties
org.quartz.scheduler.instanceName = light
org.quartz.threadPool.threadCount = 5
```

Adding threads comes last. Each one also uses a database connection, and if some job never ends, the new threads fill up too.

## What about the runs you missed?

```java
TriggerBuilder.newTrigger()
        .forJob("dailyReport")
        .withSchedule(CronScheduleBuilder
                .cronSchedule("0 * * * * ?")
                .withMisfireHandlingInstructionDoNothing())
        .build();
```

When the scheduler comes back after five minutes, the business decides what to do about the gap.

- If the job only needs to reflect the current state, skip ahead to the next run.
- If nothing may be lost, run once immediately. Such a job should not process "the last minute" but "everything since the last success." Then one run catches up, however many were missed.

Build it the second way and you never have to count missed runs.

## Finding out sooner

This kind of failure leaves no error, so failure alerts will not tell you. Record the time of each job's last success, and send an alert when it is too old. Do not run that check in the same scheduler, or it will stop along with everything else.
