---
title: "Why I replaced every printStackTrace() with log.error()"
description: "Four reasons an exception belongs in a log, and how I changed the code."
category: java-spring
date: 2026-03-12
origin: ["https://velog.io/@jahappy/Retrospective-printStackTrace%EB%A5%BC-log.error%EB%A1%9C-%EC%A0%84%EB%A9%B4-%EA%B5%90%EC%B2%B4%ED%95%9C-%EC%9D%B4%EC%9C%A0"]
---

I recently went through a project and replaced `printStackTrace()` with `log.error()`. Everyone says you should do this. I wanted to write down why.

## 1. The record survives

`printStackTrace()` writes to standard error. Unless something captures that output, it is gone after a restart.

A logging library can write to a file or send entries to a system such as the ELK stack or Datadog, so you can look into the problem later.

## 2. It affects performance less

`printStackTrace()` writes synchronously to `System.err`. When many errors happen at once, threads wait for each other to finish writing, and the whole service can slow down.

Libraries such as Logback offer asynchronous appenders that reduce this wait.

## 3. You can control it

You cannot turn off `printStackTrace()` without changing the code and deploying again.

With a logger you adjust the level in the configuration. You can quieten one noisy class and leave everything else as it is.

## 4. It carries more information

`printStackTrace()` shows the exception and nothing else. A log entry also has the time, level, thread and class name. You can add your own details as well.

## What I changed

Changing the method name is not enough. The message should say what the code was trying to do.

```java
// Before
try {
    orderService.cancel(orderId);
} catch (Exception e) {
    e.printStackTrace();
}
```

```java
// After
try {
    orderService.cancel(orderId);
} catch (Exception e) {
    log.error("Order cancellation failed. orderId={}, reason={}", orderId, e.getMessage(), e);
}
```

With SLF4J, pass the exception as the last argument and do not add `{}` for it. The logger prints the full stack trace.

A log entry is a message to whoever has to fix the problem. It should tell them enough to begin.
