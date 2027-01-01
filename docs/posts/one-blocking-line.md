---
title: "빠른 비동기 서버를 느리게 만드는 한 줄"
description: "1초 걸리는 일 하나가 상관없는 요청 50개를 모두 1초씩 멈추게 했다. Sanic과 WebFlux에서 같은 실수를 찾고, 비동기가 정말 필요한지 따져 본다."
category: java-spring
date: 2022-11-14
updated: 2027-01-01
origin: ["https://it1jina.tistory.com/218"]
---

2022년에 Python 프로젝트에서 Sanic을 쓰며 "가장 빠르다"고 적어 둔 적이 있다. Java에는 WebFlux가 있다. 둘 다 적은 스레드로 많은 요청을 처리한다. 그런데 같은 이유로 한 줄만 잘못 써도 전체가 느려진다.

## 왜 적은 스레드로 충분할까

서버가 하는 일의 대부분은 기다리는 것이다. 데이터베이스와 다른 서버의 답을 기다린다. 스레드마다 한 요청을 맡기면 기다리는 동안 스레드도 논다.

비동기 서버는 기다리는 동안 다른 요청을 처리한다. 대신 약속이 하나 있다. 기다려야 할 때는 반드시 자리를 비켜 줘야 한다.

## 약속을 어기면

```python
@app.get("/report")
async def report(request):
    rows = load_rows()          # 1초 동안 모두 멈춘다
    return json(rows)
```

`load_rows()`가 평범한 데이터베이스 라이브러리로 1초 동안 조회한다고 하자. `async`를 붙였지만 안에서는 자리를 비켜 주지 않는다.

10ms면 끝나는 가벼운 요청 50개를 함께 보내 가장 느린 것의 시간을 쟀다.

| 1초짜리 일을 처리한 방법 | 가벼운 요청 중 가장 느린 것 |
|---|---|
| 그대로 실행 | 1,001ms |
| `await`로 기다림 | 10ms |
| 다른 스레드로 보냄 | 12ms |

상관없는 요청까지 모두 1초를 기다렸다. 스레드마다 요청을 맡기는 서버였다면 느린 것은 그 요청 하나뿐이다.

이 문제는 혼자 시험할 때 보이지 않는다. 요청이 겹쳐야 드러나기 때문에 사용자가 많아진 날 처음 만난다.

## 고치기

비동기를 지원하는 라이브러리로 바꾸는 것이 가장 좋다. 바꿀 수 없다면 다른 스레드로 보낸다.

```python
@app.get("/report")
async def report(request):
    rows = await asyncio.to_thread(load_rows)
    return json(rows)
```

WebFlux도 같다.

```java
@GetMapping("/report")
public Mono<List<Row>> report() {
    return Mono.fromCallable(rowRepository::loadRows)
            .subscribeOn(Schedulers.boundedElastic());
}
```

JDBC와 JPA는 기다리는 방식이므로 WebFlux의 스레드에서 바로 부르면 안 된다. 눈으로 찾기 어려우니 테스트에서 BlockHound로 잡는다. 자리를 비켜 줘야 하는 스레드에서 기다리는 코드를 부르면 오류를 낸다.

`Thread.sleep`이나 JDBC만 문제가 되는 것은 아니다. 큰 JSON을 만들거나 이미지를 줄이는 계산도 그동안 자리를 차지한다.

## 비동기로 만들어야 할까

기다리는 라이브러리를 모두 다른 스레드로 보내고 있다면 처음부터 스레드를 쓰는 서버와 다를 것이 없다. 코드만 어려워진다. [Spring의 문서](https://docs.spring.io/spring-framework/reference/web/webflux/new-framework.html)도 JPA나 JDBC처럼 기다리는 방식의 라이브러리를 쓴다면 Spring MVC가 가장 나은 선택이라고 적고 있다.

Java 21부터는 가상 스레드도 있다.

```yaml
spring:
  threads:
    virtual:
      enabled: true
```

평소처럼 순서대로 쓴 코드가 기다릴 때 알아서 자리를 비켜 준다. Java 21에서는 `synchronized` 안에서 기다리면 비켜 주지 못하는 문제가 있었는데 24에서 고쳐졌다.

| 상황 | 선택 |
|---|---|
| JPA, JDBC를 쓰는 일반 서비스 | MVC, 필요하면 가상 스레드 |
| 여러 외부 API를 부르고 기다림이 많음 | MVC와 가상 스레드, 또는 WebFlux |
| 스트리밍, 오래 열어 두는 연결이 많음 | WebFlux |
| CPU를 많이 쓰는 계산 | 어느 쪽도 빨라지지 않는다. 작업을 나눈다 |

스레드가 늘어도 데이터베이스 연결은 그대로라는 점을 잊지 않는다. 기다리는 곳이 스레드에서 커넥션 풀로 옮겨 갈 뿐일 수 있다.

## 고르기 전에 물어볼 것

- 지금 스레드가 모자란가? CPU나 데이터베이스가 먼저 차고 있다면 바꿔도 그대로다.
- 쓰는 라이브러리가 모두 비동기를 지원하는가?
- 새벽에 오류가 났을 때 팀이 읽고 고칠 수 있는 코드인가?

프레임워크의 속도 순위는 아무 일도 하지 않는 요청으로 잰 것이다. 우리 서비스에서 시간이 어디에 쓰이는지를 먼저 재야 한다.
