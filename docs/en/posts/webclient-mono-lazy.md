---
title: "My WebClient request never went out: Mono is lazy"
description: "The code looked right, but no HTTP request was sent. Nothing happens until someone subscribes."
category: java-spring
date: 2026-02-13
origin: ["https://velog.io/@jahappy/Spring-WebFlux-WebClient-%EC%9A%94%EC%B2%AD%EC%9D%B4-%EC%A6%9D%EB%B0%9C%ED%96%88%EB%8B%A4%EB%A9%B4-Mono%EC%9D%98-Lazy-%ED%8A%B9%EC%84%B1"]
---

A colleague and I were debugging a WebClient call. The code looked correct and had plenty of logging, yet no request was sent and nothing appeared in the log.

The reason is a basic rule of Reactive Streams: nothing happens until you subscribe.

## The code

This shared method reads the raw response body, logs it, and then converts it to an object.

```java
public <T> Mono<T> requestForDto(Method method, String url, Object body, Class<T> dtoClass) {
    return webClient.method(method)
        .uri(url)
        .bodyValue(body == null ? "{}" : body)
        .exchangeToMono(resp ->
            resp.bodyToMono(String.class) // read the raw body first
                .defaultIfEmpty("")
                .flatMap(raw -> {
                    log.info("[HTTP {}] rawBody={}", resp.statusCode().value(), raw);

                    if (resp.statusCode().is2xxSuccessful()) {
                        try {
                            T dto = objectMapper.readValue(raw, dtoClass);
                            return Mono.just(dto);
                        } catch (Exception e) {
                            return Mono.error(e);
                        }
                    } else {
                        return Mono.error(new RuntimeException("HTTP Error: " + raw));
                    }
                })
        );
}
```

If you call this and see no network traffic, look at what the caller does with the result.

## Mono describes work, it does not do it

`Mono<T>` is a publisher. It does not start any network I/O until a subscriber appears.

Calling `requestForDto(...)` only builds the plan. It is like writing a recipe without turning on the stove. Without a subscription, the code inside `exchangeToMono` never runs, so the logging inside it never runs either.

## How to start it

### Without blocking

```java
webClientSender.sendBasicBatch(xRequestId, sendJson)
    .subscribe(
        result -> log.info("Response: {}", result),
        error -> log.error("Request failed: {}", error.getMessage(), error)
    );
```

### Waiting for the result

```java
T result = webClientSender.sendBasicBatch(xRequestId, sendJson).block();
```

`block()` holds the current thread until the response arrives. It is fine in a test or a Spring MVC application, but not on a WebFlux event loop thread.

In a WebFlux controller you can also return the `Mono`. The framework subscribes to it for you.

## Two practical tips

1. **Log the raw body.** If you go straight to `bodyToMono(SomeDto.class)`, the error message in a 4xx or 5xx response is easy to lose. Reading it as a `String` first makes problems much easier to trace.
2. **Handle an empty body.** `defaultIfEmpty("")` lets the chain continue when the response has no content.

When reactive code seems to do nothing, follow the chain from the start and check that it reaches a subscriber.
