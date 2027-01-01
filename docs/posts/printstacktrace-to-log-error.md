---
title: "printStackTrace()를 log.error()로 전면 교체한 이유"
description: "예외를 표준 에러로 흘려보내지 않고 로그로 남겨야 하는 네 가지 이유."
category: java-spring
date: 2026-03-12
koOnly: true
origin: ["https://velog.io/@jahappy/Retrospective-printStackTrace%EB%A5%BC-log.error%EB%A1%9C-%EC%A0%84%EB%A9%B4-%EA%B5%90%EC%B2%B4%ED%95%9C-%EC%9D%B4%EC%9C%A0"]
---

최근 프로젝트의 유지보수성을 높이기 위해 기존 코드의 `printStackTrace()`를 로깅 라이브러리의 `log.error()`로 개선하는 작업을 진행했습니다.

단순히 "남들이 쓰니까"가 아니라, 왜 이 작업이 운영 환경에서 필수적인지 그 이유를 정리해 보았습니다.

### 1. 로그의 생명주기 관리 (Persistence)

`printStackTrace()`는 에러를 표준 에러 스트림(System.err)으로만 내보냅니다.

- 문제점: 콘솔에 찍히고 나면 끝입니다. 서버가 리스타트되거나 로그 버퍼가 차면 과거의 에러 기록은 영원히 사라집니다.
- 개선: `log.error()`를 사용하면 설정에 따라 로그를 파일(`.log`)로 저장하거나, ELK 스택이나 Datadog 같은 외부 로그 수집 시스템으로 전송하여 **사후 분석**이 가능해집니다.

### 2. 애플리케이션 성능 보호 (Blocking 이슈)

운영 중인 서비스에서 `printStackTrace()`는 생각보다 위험한 녀석입니다.

- 내부 구조: `printStackTrace()`는 내부적으로 `System.err`를 사용하며, 이는 Synchronized(동기) 방식으로 작동합니다.
- 병목 현상: 에러가 폭주하는 상황에서 모든 스레드가 로그를 찍기 위해 대기(Blocking)하게 되며, 이는 서비스 전체의 응답 속도 저하로 이어집니다. 로깅 라이브러리(Logback 등)는 **비동기(Async) 어펜더**를 지원하여 성능 저하를 최소화합니다.

### 3. 로그 레벨의 유연한 제어

코드에 `printStackTrace()`를 박아두면 제어권이 없습니다.

- 운영 환경의 딜레마: 특정 에러 로그가 너무 많이 찍혀서 디스크 용량을 잡아먹어도, 코드를 수정해서 배포하지 않는 한 끌 수 없습니다.
- 로그 레벨 활용: 로깅 라이브러리를 쓰면 설정 파일(`logback.xml` 등)에서 간단히 로그 레벨을 조정하여 운영 중에도 출력 여부를 결정할 수 있습니다.

### 4. 구조화된 정보 (Context)

로그는 단순한 에러 메시지 그 이상이어야 합니다.

- printStackTrace(): 에러 스택만 보여줍니다. 언제, 누가, 어디서 발생시켰는지 알기 어렵습니다.
- log.error(): 발생 시간, 로그 레벨, 스레드명, 클래스명 등 추적에 필요한 메타데이터가 자동으로 포함됩니다.

### 어떻게 바꿨나요? (Refactoring)

단순히 메서드만 바꾸는 것이 아니라, 문맥(Context)을 담도록 수정했습니다.

### 기존 코드

```java
try {
    orderService.cancel(orderId);
} catch (Exception e) {
    // 무엇을 하려다 에러가 났는지 알 수 없고, 관리도 안 됨
    e.printStackTrace(); 
}
```

### 개선된 코드 (SLF4J + Logback 기준)

```java
try {
    orderService.cancel(orderId);
} catch (Exception e) {
    // 1. 에러 메시지에 비즈니스 파라미터를 포함
    // 2. 마지막 인자로 e를 전달하여 스택 트레이스 보존
    log.error("주문 취소 실패 - orderId: {}, 사유: {}", orderId, e.getMessage(), e);
}
```

> Tip: SLF4J의 `log.error` 마지막 인자로 예외 객체 `e`를 넘기면, 별도의 중괄호(`{}`) 표시 없이도 스택 트레이스를 전문 출력해 줍니다.

### 마치며

로그는 시스템이 개발자에게 보내는 '최후의 편지'라고 생각합니다. `printStackTrace()`라는 휘발성 메시지 대신, 체계적인 로깅을 통해 더 건강한 서비스를 만들어야겠습니다.
