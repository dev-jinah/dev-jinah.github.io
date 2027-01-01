---
title: "WebClient 요청이 사라졌다면: Mono는 구독해야 실행된다"
description: "코드는 맞는데 HTTP 요청이 나가지 않을 때 확인할 구독 체인."
category: java-spring
date: 2026-02-13
koOnly: true
origin: ["https://velog.io/@jahappy/Spring-WebFlux-WebClient-%EC%9A%94%EC%B2%AD%EC%9D%B4-%EC%A6%9D%EB%B0%9C%ED%96%88%EB%8B%A4%EB%A9%B4-Mono%EC%9D%98-Lazy-%ED%8A%B9%EC%84%B1"]
---

최근 실무에서 동료와 함께 디버깅하며 다시금 확인한 **WebClient의 핵심 동작 원리**를 정리해 보려 합니다.

분명히 코드는 완벽해 보이고, 로깅 로직까지 꼼꼼하게 넣었는데 **실제 HTTP 요청이 나가지 않거나 로그가 찍히지 않는 상황**을 겪어보셨나요? 결론부터 말씀드리면, 이는 "Reactive Streams는 구독(Subscribe)하기 전까지 아무 일도 일어나지 않는다"는 대원칙 때문입니다.

## 1. 문제의 발단

아래는 응답 바디를 미리 확인하고 상세한 로그를 남기기 위해 `exchangeToMono`를 활용해 작성한 공통 요청 로직입니다.

```java
public <T> Mono<T> requestForDto(Method method, String url, Object body, Class<T> dtoClass) {
    return webClient.method(method)
        .uri(url)
        .bodyValue(body == null ? "{}" : body)
        .exchangeToMono(resp -> 
            resp.bodyToMono(String.class) // Raw Body를 먼저 받음
                .defaultIfEmpty("") 
                .flatMap(raw -> {
                    // 로그 기록
                    log.info("[HTTP {}] rawBody={}", resp.statusCode().value(), raw);

                    if (resp.statusCode().is2xxSuccessful()) {
                        try {
                            // DTO 변환 후 리턴
                            T dto = objectMapper.readValue(raw, dtoClass);
                            return Mono.just(dto);
                        } catch (Exception e) {
                            return Mono.error(e);
                        }
                    } else {
                        // 에러 발생 시 로그와 함께 에러 전달
                        return Mono.error(new RuntimeException("HTTP Error: " + raw));
                    }
                })
        );
}
```

위 메서드를 호출했지만, **네트워크 탭이나 서버 로그에 아무런 반응이 없다면** 호출부에서 결과를 어떻게 처리했는지 확인해야 합니다.

## 2. 핵심 원인: Mono는 Lazy(지연 실행) 방식이다

`WebClient`가 반환하는 `Mono<T>`는 Publisher(발행자)입니다. Reactive Streams 스펙에서 Publisher는 Subscriber(구독자)가 나타나기 전까지 데이터를 생성하거나 네트워크 I/O를 시작하지 않습니다.

즉, `requestForDto(...)`를 호출하는 행위는 "이러한 절차로 실행할 계획(Pipeline)을 세우는 것"이지, 실제 실행 버튼을 누르는 것이 아닙니다. 조립도만 그려놓고 공장을 가동하지 않은 상태와 같습니다. 호출만 하고 구독하지 않으면 `exchangeToMono` 내부 로직은 아예 진입조체 하지 않습니다.

## 3. 해결 방법: 실행 스위치 올리기

이 파이프라인을 실제로 구동시키려면 최종 단계에서 구독(Subscription)이 일어나야 합니다.

### 방법 1: 비동기 논블로킹 방식 (`.subscribe()`)

결과를 기다리지 않고 비동기로 처리할 때 사용합니다. 호출부에서 반드시 `subscribe`를 명시해야 실제 HTTP 요청이 전송됩니다.

```java
webClientSender.sendBasicBatch(xRequestId, sendJson)
    .subscribe(
        result -> log.info("테스트 발송 응답: {}", result),
        error -> log.error("테스트 발송 에러: {}", error.getMessage(), error)
    );
```

### 방법 2: 동기 방식 (`.block()`)

결과가 올 때까지 현재 스레드를 대기시킵니다. (주로 비-리액티브 환경인 Spring MVC나 테스트 코드에서 사용합니다.)

```java
T result = webClientSender.sendBasicBatch(xRequestId, sendJson).block();
```

## 4. 실무 기술 팁

1. **Raw Body 로깅의 중요성**: `bodyToMono(Class)`를 바로 사용하면 4xx, 5xx 에러가 났을 때 서버가 보내준 구체적인 에러 메시지(바디)를 로그로 남기기 어렵습니다. 위 예제처럼 `String.class`로 먼저 받고 로깅한 뒤 `ObjectMapper`로 수동 변환하는 방식이 유지보수와 디버깅 측면에서 훨씬 유리합니다.
2. **Default 값 처리**: 응답 바디가 비어있을 경우를 대비해 `.defaultIfEmpty("")` 등을 체이닝하여 `null`로 인한 `NPE`나 스트림 중단을 방지하는 것이 좋습니다.

## 결론 및 요약

> "No Subscribe, No HTTP Request."

WebClient는 호출하는 것만으로는 아무 일도 하지 않습니다. 리액티브 파이프라인은 마지막에 `.subscribe()`나 `.block()`이 호출되거나, Spring WebFlux 프레임워크에 의해 최종적으로 반환되어 처리될 때 비로소 살아 움직입니다.

실무에서 로직이 실행되지 않는다면, 구독 체인(Subscription Chain)이 중간에 끊기지는 않았는지 반드시 확인해 보세요.
