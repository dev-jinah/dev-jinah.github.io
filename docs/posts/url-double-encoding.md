---
title: "URL 이중 인코딩 이슈 해결"
description: "이미 인코딩된 URL을 다시 인코딩해 파라미터가 깨진 문제와 경우를 나눠 처리한 방법."
category: java-spring
date: 2026-01-13
koOnly: true
origin: ["https://it1jina.tistory.com/286"]
---

최근 랜딩 URL 처리 과정에서 **URL이 비정상적으로 길어지며 깨지는 이슈**가 발생했다.  
원인을 추적해보니 이미 인코딩된 URL을 다시 인코딩하면서 발생한 이중 인코딩(Double Encoding) 문제였다.

이번 글에서는 다음 내용을 정리해본다.

- 어떤 형태로 문제가 발생했는지
- 왜 UriComponentsBuilder 사용 시 이중 인코딩이 발생할 수 있는지
- “인코딩이 필요한 경우에만” 인코딩을 적용하도록 어떻게 수정했는지

## 문제 상황

### 정상 URL 예시 (마스킹)

```
https://landing.example.com/?da_ref=BASE64_VALUE=
```

하지만 URL 생성 로직을 거친 뒤, 아래와 같이 **파라미터 값이 비정상적으로 변형**되었다.

```
https://landing.example.com/?da_ref=BASE64_VALUE2525252525253D
&mo_source=...
&mo_medium=...
&mo_campaign=...
&mo_content=...%2F...%3D%3D
```

특히 `da_ref` 값에 252525... 같은 패턴이 반복적으로 붙었는데,  
이는 % 문자가 %25로 **여러 번 인코딩되었을 때 나타나는 전형적인 증상**이다.

## 원인 분석

### 1) 이미 인코딩된 값에 encode()를 다시 적용한 경우

- Base64나 트래킹 파라미터에는 `=`, `/`, `+` 같은 문자가 포함될 수 있다.
- 처음 인코딩하면 `=`는 `%3D`가 된다.
- 여기에 `encode()`를 다시 적용하면 `%`가 `%25`로 바뀌어 `%253D`, `%25253D`처럼 계속 누적된다.

### 2) UriComponentsBuilder의 동작 특성

- encode()  
    → URL 전체를 인코딩 (이미 인코딩된 값도 다시 처리될 수 있음)
- build(true)  
    → 이미 인코딩된 값은 그대로 유지 (재인코딩 방지)

즉,

> **이미 인코딩된 URL에 encode()가 다시 적용된 것이 문제의 원인**이었다.

## 해결 전략

원칙은 단순하다.

- **이미 인코딩된 URL은 재인코딩하지 않는다**
- **한글/공백 등 실제로 인코딩이 필요한 경우에만 인코딩한다**

이를 위해 URL을 다음 3가지 케이스로 분리해 처리했다.

| 경우 | 처리 방식 |
| --- | --- |
| 이미 `%XX` 형태가 포함된 URL | `build(true)`로 값 유지 |
| 한글, 공백 등 인코딩이 필요한 문자 포함 | `encode()` 적용 |
| 순수 ASCII URL | 원본 그대로 사용 |

## 최종 적용 코드

```
private static String encodeUrl(String url) {
    if (url == null || url.isEmpty()) {
        return url;
    }

    try {
        // 1. 이미 %XX 형태의 인코딩이 있는지 확인
        if (url.contains("%")) {
            // 이미 인코딩된 URL - 재인코딩 방지
            return UriComponentsBuilder
                    .fromUriString(url)
                    .build(true)
                    .toUriString();
        }

        // 2. 한글이나 인코딩이 필요한 문자가 있는지 확인
        boolean needsEncoding = false;
        for (char c : url.toCharArray()) {
            if (c > 127 || c == ' ') {
                needsEncoding = true;
                break;
            }
        }

        if (needsEncoding) {
            // 인코딩이 필요한 경우에만 encode 수행
            return UriComponentsBuilder
                    .fromUriString(url)
                    .encode()
                    .toUriString();
        } else {
            // 인코딩이 필요 없는 경우 원본 반환
            return url;
        }
    } catch (Exception e) {
        // URL 파싱 실패 시 원본 반환
        return url;
    }
}
```

## 결과 검증 (마스킹)

### 한글 포함 URL (인코딩 필요)

```
https://shop.example.com/product/상품명-옵션/123
```

→ 정상적으로 인코딩 적용

```
https://shop.example.com/product/%EC%83%81%ED%92%88%EB%AA%85-%EC%98%B5%EC%85%98/123
```

### 이미 인코딩된 URL

- 기존 %2F, %3D 등이 포함된 경우에도 **값 유지**
- 재인코딩으로 %25가 누적되는 현상 제거

## 마무리

UriComponentsBuilder는 매우 편리하지만,  
**이미 인코딩된 URL에 encode()를 다시 적용하면** 트래킹 파라미터가 쉽게 깨질 수 있다.

이번 수정의 핵심은 다음 한 줄로 정리할 수 있다.

> “필요한 경우에만 인코딩하고, 이미 인코딩된 값은 그대로 유지한다.”

URL 조합, 트래킹 파라미터, 외부 랜딩을 다루는 로직이라면 한 번쯤 꼭 점검해볼 만한 포인트라고 생각한다.
