---
title: "배포했는데 예전 화면이 보일 때"
description: "Ctrl+Shift+R을 눌러 달라고 안내하는 대신 할 수 있는 일. 캐시 설정과 이미 열려 있는 화면을 나눠서 생각한다."
category: frontend
date: 2021-01-01
updated: 2027-01-01
period: half
---

고친 화면을 배포했는데 사용자에게는 예전 화면이 보인다. Ctrl+Shift+R을 누르면 새 화면이 나온다. 배포할 때마다 모든 사람에게 이 키를 알려 줄 수는 없다.

원인은 두 가지다. 브라우저가 파일을 저장해 두었거나, 배포하기 전에 연 화면을 그대로 쓰고 있다.

## 파일마다 다르게 저장하게 한다

Vite나 Vue CLI로 빌드하면 `index-4f2a91.js`처럼 내용에 따라 이름이 바뀐다. 내용이 달라지면 이름도 달라지므로 이 파일은 오래 저장해도 된다.

`index.html`은 이름이 늘 같다. 어떤 JS 파일을 읽을지 여기에 적혀 있어서, 이 파일이 예전 것이면 나머지도 모두 예전 것이 된다.

```nginx
location = /index.html {
    add_header Cache-Control "no-cache";
}

location /assets/ {
    add_header Cache-Control "public, max-age=31536000, immutable";
    try_files $uri =404;
}

location / {
    try_files $uri /index.html;
}
```

`no-cache`는 저장하지 말라는 뜻이 아니다. 쓰기 전에 바뀌었는지 서버에 물어보라는 뜻이다. 바뀌지 않았으면 다시 받지 않으므로 부담이 작다.

`/assets/`에서 없는 파일을 `index.html`로 돌려주지 않는 것도 중요하다. JS를 요청했는데 HTML이 오면 `Unexpected token '<'`라는 알아보기 어려운 오류가 난다.

## 이미 열려 있는 화면

한 페이지로 동작하는 화면은 새로고침하지 않으면 며칠이고 예전 코드로 돈다. 캐시 설정으로는 해결되지 않는다.

빌드할 때 버전을 넣는다.

```js
// vite.config.js
export default {
  define: {
    __APP_VERSION__: JSON.stringify(process.env.APP_VERSION ?? 'dev'),
  },
}
```

같은 버전을 적은 `version.json`도 함께 배포하고, 사용자가 탭으로 돌아올 때 비교한다.

```js
const checkVersion = async () => {
  const res = await fetch('/version.json', { cache: 'no-store' })
  if (!res.ok) return

  const { version } = await res.json()
  if (version !== __APP_VERSION__) updateAvailable.value = true
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') checkVersion()
})
```

다르면 "새 버전이 있습니다"라고 알리고 새로고침 버튼을 보여 준다. 마음대로 새로고침하지 않는다. 입력하던 내용이 사라지기 때문이다.

버전은 손으로 고치지 않고 커밋 번호나 빌드 번호를 쓴다. 손으로 적으면 잊는 날이 생기고, 화면과 서버의 버전이 어긋난다.

## 메뉴를 눌렀는데 아무 일도 없을 때

화면을 나눠서 받는 구조에서는 메뉴를 누를 때 그 화면의 파일을 받는다. 배포하면서 예전 파일을 지웠다면 404가 나고 화면이 바뀌지 않는다. Vite는 이때 이벤트를 보낸다.

```js
window.addEventListener('vite:preloadError', () => {
  updateAvailable.value = true
})
```

예전 파일을 바로 지우지 않고 한동안 함께 두면 이런 일이 줄어든다.

## 서버가 먼저 바뀌는 순간

예전 화면이 새 서버에 요청하는 시간은 반드시 있다. 새 필드를 꼭 필요한 값으로 만들거나 쓰던 필드를 바로 지우면 그 화면에서 오류가 난다. 서버는 한동안 예전 요청도 받아 주고, 모두 넘어온 뒤에 정리한다.

## 배포한 뒤 확인하기

- 시크릿 창으로만 확인하지 않는다. 캐시가 없어서 늘 새 화면이 나온다.
- 배포 전에 연 탭을 남겨 두고 메뉴를 눌러 본다.
- 개발자 도구의 네트워크 탭에서 `index.html`의 응답 헤더를 본다.
