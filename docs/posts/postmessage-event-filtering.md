---
title: "새로고침만 하면 결제 오류가 뜬 이유: postMessage 필터링"
description: "모든 message 이벤트를 결제 응답으로 처리하던 코드와 origin, source, type을 확인하도록 고친 과정."
category: frontend
date: 2026-04-09
featured: true
koOnly: true
origin: ["https://velog.io/@jahappy/%EC%83%88%EB%A1%9C%EA%B3%A0%EC%B9%A8-%ED%96%88%EB%8A%94%EB%8D%B0-%EB%AF%B8%ED%99%95%EC%9D%B8-%EC%98%A4%EB%A5%98-%EB%9C%A8%EB%8A%94-%EC%9D%B4%EC%9C%A0"]
---

결제 화면에서 새로고침만 하면 “미확인 오류가 발생했습니다.”라는 팝업이 뜨는 현상을 발견했습니다. 처음엔 API 응답 문제인 줄 알았으나, 범인은 프론트엔드의 **이벤트 처리 로직**에 있었습니다.

### 문제의 시작점

```javascript
window.addEventListener("message", paymentMessageEvent)
```

이 한 줄의 코드가 모든 문제의 시작이었습니다. 이 코드는 브라우저로 들어오는 **모든 `message` 이벤트**를 아무런 제약 없이 수신합니다.

### 왜 문제가 되었을까?

`message` 이벤트는 우리가 생각하는 것보다 훨씬 빈번하게 발생합니다.

- `iframe` 내부에서 주고받는 메시지
- 브라우저 확장 프로그램이 보내는 메시지
- **새로고침 시** 브라우저나 외부 스크립트에서 발생하는 메시지

우리는 이 수많은 메시지를 **필터링 없이** 전부 결제 로직으로 처리하고 있었습니다.

### 결정타: 잘못된 조건문

가장 결정적인 이유는 필터링 조건문의 문법 오류였습니다.

```javascript
// 의도: kcp 타입이 아니면 리턴(무시)해라
if (!t.data.type == "kcp") return;
```

실제 동작: `!t.data.type`이 먼저 평가되어 `false` 또는 `true`가 되고, 이를 `"kcp"`와 비교하게 됩니다. 즉, 제대로 된 필터링이 전혀 되지 않았던 것이죠.

결국 이런 흐름으로 오류가 발생했습니다:

1. 새로고침 발생
2. 결제와 무관한 `message`가 들어옴
3. 필터링을 통과해 결제 처리 로직 실행
4. 결제 결과(`paymentResult`) 정보가 없음
5. "미확인 오류" 출력

### 해결 방법: 철저한 검문검색

`postMessage`를 사용할 때는 보안과 정확성을 위해 반드시 다음 3가지를 체크해야 합니다.

```javascript
const paymentMessageEvent = (event) => {
  // 1. 어디서 온 메시지인가? (보안)
  if (event.origin !== EXPECTED_ORIGIN) return;

  // 2. 누가 보냈는가? (출처 확인)
  if (event.source !== iframe.contentWindow) return;

  // 3. 우리가 원하는 타입의 메시지인가? (데이터 확인)
  if (event.data?.type !== "kcp") return;

  // 이후 결제 로직 실행...
};
```

- Origin: 허용된 도메인에서 온 메시지인지 확인합니다.
- Source: 특정 `iframe`에서 온 메시지인지 확인하여 다른 창의 간섭을 막습니다.
- Type: 메시지 데이터 내의 타입을 정확히 비교합니다. (`!==` 연산자 사용)

`postMessage`는 강력한 만큼 위험합니다. `window.addEventListener("message")`를 쓸 때는 **선택이 아닌 필수**로 필터링 로직을 넣어야 한다는 점을 다시 한번 배웠습니다.

그리고 조건문 작성할 때 느낌표(`!`) 위치... 정말 조심해야겠네요.

> 요약: "새로고침 문제처럼 보였지만, 사실은 느슨한 이벤트 필터링이 만든 해프닝이었다."
