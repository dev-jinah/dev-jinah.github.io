---
title: "응답 헤더가 두 번 나온다: addHeader와 setHeader"
description: "요청 ID를 붙였더니 오류 응답에서만 헤더가 두 개였다. 이유를 따라가며 요청 ID를 다루는 필터를 완성한다."
category: java-spring
date: 2024-01-01
updated: 2027-01-01
period: half
---

요청마다 고유한 ID를 붙이면 여러 서버의 로그를 하나로 이어 볼 수 있다. 그런데 이런 응답이 나올 때가 있다.

```text
HTTP/1.1 500
X-Request-Id: 7f3a2c10
X-Request-Id: 7f3a2c10
```

## 이름이 비슷한 두 메서드

- `addHeader`는 같은 이름이 있어도 하나 더 붙인다.
- `setHeader`는 있던 값을 지우고 새로 쓴다.

`Set-Cookie`처럼 여러 번 나와도 되는 헤더에는 `addHeader`가 맞다. 요청 ID처럼 하나여야 하는 값에는 `setHeader`를 쓴다.

## 왜 오류일 때만 두 번일까

Spring MVC에서 처리하지 못한 예외가 나면 서블릿 컨테이너가 `/error`로 요청을 한 번 더 보낸다. 이때 인터셉터의 `preHandle`도 다시 실행된다. 정상 응답에서는 한 번, 오류 응답에서는 두 번 붙는 이유다.

앞단의 프록시도 같은 이름의 헤더를 붙인다면 또 겹칠 수 있다. 어디서 만들지 한 곳으로 정해야 한다.

## 필터로 정리하기

```java
@Component
public class RequestIdFilter extends OncePerRequestFilter {

    private static final String HEADER = "X-Request-Id";
    private static final Pattern SAFE = Pattern.compile("[A-Za-z0-9-]{8,64}");

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                    FilterChain chain) throws ServletException, IOException {
        String id = request.getHeader(HEADER);
        if (id == null || !SAFE.matcher(id).matches()) {
            id = UUID.randomUUID().toString();
        }
        response.setHeader(HEADER, id);
        MDC.put("requestId", id);
        try {
            chain.doFilter(request, response);
        } finally {
            MDC.remove("requestId");
        }
    }
}
```

- **들어온 값을 그대로 믿지 않는다.** 길이와 글자를 확인하지 않으면 로그에 이상한 줄을 끼워 넣을 수 있다.
- **MDC는 반드시 지운다.** 스레드를 다시 쓰기 때문에 남겨 두면 다음 요청의 로그에 엉뚱한 ID가 찍힌다.
- 비동기 작업으로 넘어가면 MDC가 따라가지 않는다. 직접 옮겨 줘야 한다.

## 테스트

정상 응답만 확인하면 이 문제를 놓친다. 일부러 예외를 내는 주소를 하나 두고, 헤더가 정확히 하나인지 확인한다. 오류 응답이야말로 요청 ID가 가장 필요한 순간이다.
