---
title: "NullPointerException을 방지하는 5가지 방법"
description: "리터럴 비교부터 Objects, Optional, 패턴 매칭까지."
category: java-spring
date: 2026-01-19
koOnly: true
origin: ["https://velog.io/@jahappy/NullPointerExceptionNPE%EC%9D%84-%EB%B0%A9%EC%A7%80%ED%95%98%EB%8A%94-5%EA%B0%80%EC%A7%80-%EB%B0%A9%EB%B2%95"]
---

코드 리뷰를 하다 보면 객체 비교를 위해 `equals()` 함수를 사용하는 코드를 자주 마주합니다. 하지만 비교 대상이 `null`일 경우 어김없이 `NullPointerException(NPE)`이 발생하곤 하죠.

자바에서 NPE를 우아하게 처리하고 예방할 수 있는 방법들을 정리해 봅니다.

### 1. 리터럴 문자열에서 equals 호출하기

가장 간단하면서도 확실한 방법입니다. 변수가 아닌 **확실한 리터럴 값**을 기준으로 메소드를 호출하면 변수가 `null`이라도 안전합니다.

```java
String ptr = null;

// 잘못된 예: NullPointerException 발생 위험!
if (ptr.equals("abc")) { ... }

// 올바른 예: 리터럴 문자열에서 호출 (안전)
if ("abc".equals(ptr)) { ... }
```

### 2. 예외 처리(try-catch)와 유효성 검사

NPE가 발생할 수 있는 지점을 try-catch로 감싸거나, 메소드 진입점에서 throw를 통해 명확한 에러 메시지를 던집니다.

```java
public static int getLength(String s) { 
    if (s == null) {
        // null일 경우 명확한 예외를 던져 원인을 알림
        throw new IllegalArgumentException("The argument cannot be null");
    } 
    return s.length(); 
}
```

### 3. 삼항 연산자로 기본값 제어

NPE를 피하기 위해 기본값을 할당해야 하는 단순 로직에서 여전히 가장 효율적입니다.

```java
String s = null;

// null이면 "0", 아니면 길이를 반환
System.out.println((s == null) ? "0" : s.length());
```

### 4. Optional로 '값이 없음'을 명시하기

단순한 null 체크를 넘어, 비즈니스 로직에서 "값이 없을 수도 있음"을 표현할 때는 Optional이 표준입니다.

```java
// 올바른 예: 값이 null일 가능성이 있다면 ofNullable()
Optional<String> optVal = Optional.ofNullable(null); 

// 기본값 설정이나 예외 처리를 체이닝으로 우아하게 처리
String result = optVal.orElse("default");
```

### 5. Objects 클래스 사용 (추천)

자바에서 가장 권장되는 방식입니다. java.util.Objects.equals(a, b)는 내부적으로 두 인자의 null 여부를 먼저 확인하기 때문에 직접적인 if 문 사용을 줄여줍니다.

```java
String aa = null;
String bb = "google";

// 내부 로직: (a == b) || (a != null && a.equals(b))
if (Objects.equals(aa, bb)) {
    // ...
}
```

Tip: Objects.requireNonNull()을 사용하면 필독 값이 null일 때 즉시 예외를 발생시켜 에러의 위치를 명확히 파악할 수 있습니다.

### 현대적인 패턴 매칭 (Java 17/21+)

최신 자바에서는 instanceof 패턴 매칭을 통해 null 체크와 타입 변환을 한 번에 처리합니다.

```java
if (obj instanceof String s && s.equals("target")) {
    // obj가 null이 아니고, String 타입이며, 값이 "target"인 경우에만 진입
    System.out.println(s.toUpperCase());
}
```

2022년에 처음 이 글을 정리했을 때보다 지금은 Record, 패턴 매칭, Loom 프로젝트 등 자바의 생태계가 훨씬 풍성해졌습니다. 하지만 기술이 변해도 "누가 내 코드를 봐도 명확하게 의도를 파악할 수 있는가"에 대한 고민은 변하지 않는 것 같습니다.

단순히 if (obj != null)로 도배하는 코드보다는, 상황에 맞게 Objects.equals()나 Optional을 적재적소에 사용하는 것이 더 견고하고 읽기 좋은 코드를 만드는 길입니다.
