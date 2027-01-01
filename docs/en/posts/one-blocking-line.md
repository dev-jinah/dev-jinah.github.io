---
title: "The one line that slows down a fast async server"
description: "One task that took a second made 50 unrelated requests wait a full second each. The same mistake in Sanic and WebFlux, and whether you need async at all."
category: java-spring
date: 2022-11-14
updated: 2027-01-01
origin: ["https://it1jina.tistory.com/218"]
---

In 2022 I used Sanic in a Python project and noted that it was "the fastest." Java has WebFlux. Both handle many requests with few threads. For the same reason, one wrong line can slow everything down.

## Why a few threads are enough

Most of what a server does is wait, for the database or for another server. Give each request its own thread, and the thread sits idle while it waits.

An async server handles other requests in the meantime. In return there is one rule: whenever you have to wait, you must step aside.

## What happens when you break the rule

```python
@app.get("/report")
async def report(request):
    rows = load_rows()          # Everything stops for one second
    return json(rows)
```

Suppose `load_rows()` uses an ordinary database library and takes one second. The function says `async`, but inside it never steps aside.

I sent 50 light requests that take 10 ms alongside it, and measured the slowest of them.

| How the one-second task ran | Slowest light request |
|---|---|
| Called directly | 1,001 ms |
| Waited for with `await` | 10 ms |
| Sent to another thread | 12 ms |

Requests that had nothing to do with it all waited a second. On a server with one thread per request, only the slow one would have been slow.

You do not see this when testing alone. Requests have to overlap, so you meet it for the first time on a busy day.

## Fixing it

The best fix is a library that supports async. If you cannot change it, send the work to another thread.

```python
@app.get("/report")
async def report(request):
    rows = await asyncio.to_thread(load_rows)
    return json(rows)
```

WebFlux is the same.

```java
@GetMapping("/report")
public Mono<List<Row>> report() {
    return Mono.fromCallable(rowRepository::loadRows)
            .subscribeOn(Schedulers.boundedElastic());
}
```

JDBC and JPA block, so never call them directly on a WebFlux thread. Such calls are hard to spot by eye. BlockHound finds them in tests by throwing an error when blocking code runs on a thread that must not block.

`Thread.sleep` and JDBC are not the only problems. Building a large JSON document or resizing an image also keeps the thread to itself.

## Do you need async?

If you are sending every blocking library to another thread, you have rebuilt a server that uses threads, with harder code. [Spring's own documentation](https://docs.spring.io/spring-framework/reference/web/webflux/new-framework.html) says that if you use blocking libraries such as JPA or JDBC, Spring MVC is the best choice.

Since Java 21 there are also virtual threads.

```yaml
spring:
  threads:
    virtual:
      enabled: true
```

Code written in the ordinary step-by-step way then steps aside by itself when it waits. In Java 21 it could not do so while waiting inside `synchronized`. Java 24 fixed that.

| Situation | Choice |
|---|---|
| An ordinary service with JPA or JDBC | MVC, with virtual threads if needed |
| Many calls to outside APIs and a lot of waiting | MVC with virtual threads, or WebFlux |
| Streaming, or many connections that stay open | WebFlux |
| Heavy calculation | Neither makes it faster. Divide the work |

Remember that more threads do not mean more database connections. The waiting may simply move from the threads to the connection pool.

## Ask before you choose

- Are threads what you are short of? If the CPU or the database fills up first, changing this changes nothing.
- Do all your libraries support async?
- When it fails at night, can your team read and fix this code?

Framework speed rankings are measured with requests that do nothing. First measure where the time goes in your own service.
