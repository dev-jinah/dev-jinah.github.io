---
title: "갑자기 로그인 화면으로 튕기는 이유: 401, 403, 504 나눠서 처리하기"
description: "모든 오류를 로그인 화면으로 보내면 사용자는 작성하던 내용을 잃는다. Vue와 axios로 상황마다 다르게 처리한다."
category: frontend
date: 2024-01-01
updated: 2027-01-01
period: half
---

긴 글을 쓰고 저장을 눌렀는데 로그인 화면이 나온다. 다시 로그인하면 글은 사라져 있다. 세션이 끝난 것이 아니라 서버가 잠깐 늦었을 뿐인데도 그렇다. 오류가 나면 무조건 로그인으로 보내는 코드 때문이다.

## 상태 코드마다 할 일이 다르다

| 코드 | 뜻 | 화면이 할 일 |
| --- | --- | --- |
| 401 | 누구인지 모른다 | 토큰을 갱신하고 안 되면 로그인 |
| 403 | 누구인지 알지만 권한이 없다 | 권한이 없다고 알린다. 로그인해도 같다 |
| 502, 503, 504 | 서버 쪽 문제 | 화면을 그대로 두고 다시 시도하게 한다 |
| 응답 없음 | 네트워크 문제 | 연결을 확인하라고 알린다 |

403에서 로그인 화면으로 보내면 로그인하고, 다시 403을 받고, 다시 로그인하는 일이 반복된다.

## 갱신은 한 번만

화면 하나가 API 다섯 개를 동시에 부르면 401도 다섯 번 온다. 각자 갱신하면 먼저 쓴 갱신 토큰 때문에 나머지가 실패할 수 있다. 진행 중인 갱신이 있으면 함께 기다리게 한다.

```js
let refreshing = null

function refreshOnce() {
  refreshing ??= api.post('/auth/refresh', null, { skipRefresh: true })
    .finally(() => { refreshing = null })
  return refreshing
}

api.interceptors.response.use(
  response => response,
  async error => {
    const { config, response } = error
    if (response?.status !== 401 || config.skipRefresh || config.retried) {
      throw error
    }
    config.retried = true
    try {
      await refreshOnce()
    } catch (refreshError) {
      if (refreshError.response?.status === 401) goToLogin()
      throw refreshError
    }
    return api(config)
  }
)
```

- `retried`가 없으면 갱신한 뒤에도 401이 올 때 끝없이 반복한다.
- 갱신 요청이 504로 실패했을 때는 로그인으로 보내지 않는다. 세션이 살아 있을 수 있다.
- 결제나 메시지 발송처럼 두 번 실행되면 안 되는 요청은 서버가 401을 주기 전에 아무 일도 하지 않았는지 확인해야 한다.

## 돌아올 주소 확인하기

로그인한 다음에는 보던 화면으로 돌려보낸다. 이때 주소를 그대로 믿으면 위험하다. `?returnUrl=https://evil.example`을 넣은 링크를 만들면, 우리 사이트에서 로그인한 사용자를 가짜 사이트로 보낼 수 있다.

```js
export function safeReturnUrl(value, origin = location.origin) {
  try {
    const url = new URL(value, origin)
    return url.origin === origin ? url.pathname + url.search + url.hash : '/'
  } catch {
    return '/'
  }
}
```

`/`로 시작하는지만 보면 부족하다. `//evil.example`도 `/`로 시작하지만 다른 사이트로 간다.

## 작성하던 내용 지키기

로그인 화면으로 보내야 한다면 먼저 입력한 내용을 `sessionStorage`에 저장한다. 비밀번호나 카드 번호는 저장하지 않는다. 화면을 옮기지 않고 로그인 창을 위에 띄우는 방법도 있다.

## 버튼을 숨기는 것은 편의일 뿐

권한이 없는 버튼을 숨기면 사용자가 헷갈리지 않는다. 그래도 API는 반드시 따로 확인해야 한다. 숨긴 버튼의 주소는 누구나 알아낼 수 있다.

## 확인할 상황

개발자 도구에서 토큰을 지우고 저장해 본다. 서버를 끄고 저장해 본다. 권한이 없는 계정으로 주소를 직접 입력해 본다. 세 번 모두 입력한 내용이 남아 있으면 된다.
