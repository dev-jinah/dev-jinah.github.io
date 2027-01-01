---
title: "What makes a log useful"
description: "Where to write logs, which level to use, and what to include so they help during an incident."
category: java-spring
date: 2026-01-18
origin: ["https://velog.io/@jahappy/%EC%9A%B4%EC%98%81%EC%9D%98-%EB%88%88%EC%9D%B4-%EB%90%98%EC%96%B4%EC%A3%BC%EB%8A%94-%EB%A1%9C%EA%B7%B8-Log4j-%EC%A0%84%EB%9E%B5%EC%A0%81-%ED%99%9C%EC%9A%A9%EB%B2%95"]
---

A good log lets you go back and see what happened. During an incident it is often the only evidence you have.

I once wrote a short guide to configuring Log4j. This time I want to cover what is worth logging.

## Why logs matter

- **They show the flow.** You can see the order in which things happened.
- **They keep the data.** Recording a request and its response helps you check whether the values were right.
- **They speed up recovery.** A stack trace leads you to the place that failed.

## Where to write them

Log4j 1.x reached end of life in 2015. For a new project, use Log4j 2 or Logback. The advice below applies to either.

**Console.** Useful while developing. In production, writing too much to the console can slow the application down. In containers, though, the console is often where the platform collects logs from, so check how yours works.

**Files.** If you write to files, rotate them. Split them by date, limit their size and delete old ones, or one day they will fill the disk.

## Use levels consistently

| Level | Use it for |
| --- | --- |
| `DEBUG` | Details you need while developing |
| `INFO` | A business process starting or finishing |
| `WARN` | Something unexpected that the system handled, such as a retry |
| `ERROR` | A failure that someone needs to look at |

If everything is an `ERROR`, nobody will read them.

## Include the context

"Error occurred" helps no one. Say what was being done and to which item.

```java
log.error("Order cancellation failed. orderId={}", orderId, e);
```

Keep personal data such as names and phone numbers out of it.

## Let the logger build the message

```java
// Builds the string even when DEBUG is off
log.debug("Data: " + data);

// Builds it only when needed
log.debug("Data: {}", data);
```

In 2022 I was thinking about how to write logs. Now I think about who will read them, usually in a hurry. That may well be me.

*This is a rewrite of a post from my personal blog in 2022.*
