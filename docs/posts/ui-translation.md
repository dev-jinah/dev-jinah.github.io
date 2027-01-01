---
title: "번역 파일만 만들면 끝날까: 다국어 화면을 준비하는 순서"
description: "글자를 파일로 빼는 것은 시작일 뿐이다. 문장의 순서, 복수형, 날짜, 길이, 서버 오류까지 미리 정해 두어야 할 것들."
category: frontend
date: 2019-07-01
updated: 2027-01-01
period: half
---

한국어로 만든 화면에 영어를 더해야 한다. 글자를 찾아서 파일로 옮기고 번역을 맡기면 될 것 같다. 막상 해 보면 글자를 옮기는 일은 가장 쉬운 부분이다.

## 문장을 잘라서 잇지 않는다

```js
// 안 되는 방법
const text = count + t('files') + t('deleted')
```

한국어에서는 그럴듯하지만 영어로 바꾸면 순서가 맞지 않는다. 언어마다 말의 순서가 다르므로 문장을 통째로 번역하게 한다.

```js
const messages = {
  ko: { files: { deleted: '파일 {n}개를 삭제했습니다' } },
  en: {
    files: {
      deleted: 'No files deleted | {n} file deleted | {n} files deleted',
    },
  },
}

t('files.deleted', count)
```

영어는 한 개일 때와 여러 개일 때 모양이 다르다. 러시아어는 3개와 5개도 다르다. 한국어만 생각하면 필요 없어 보이는 복수형 기능을 처음부터 쓰는 이유다.

## 날짜와 숫자는 번역하지 않는다

```js
const date = new Intl.DateTimeFormat(locale, {
  dateStyle: 'medium',
  timeZone: 'Asia/Seoul',
}).format(new Date(order.createdAt))

const amount = new Intl.NumberFormat(locale).format(1234567.5)
```

같은 날짜와 숫자를 네 지역에서 출력해 봤다.

| | 날짜 | 숫자 |
|---|---|---|
| 한국어 | 2019. 7. 4. | 1,234,567.5 |
| 영어(미국) | Jul 4, 2019 | 1,234,567.5 |
| 영어(영국) | 4 Jul 2019 | 1,234,567.5 |
| 독일어 | 04.07.2019 | 1.234.567,5 |

`07/04/2019`라고 직접 만들면 미국에서는 7월 4일, 영국에서는 4월 7일이 된다. 독일에서는 쉼표와 점의 역할이 반대다. 브라우저가 이미 알고 있는 규칙이니 직접 만들지 않는다.

언어와 시간대는 다른 문제다. 영어를 쓰는 사람이 서울에 있을 수도 있다. 서버는 UTC로 저장하고, 어느 시간대로 보여 줄지 따로 정한다.

## 서버가 보낸 문장

화면은 모두 영어인데 오류 메시지만 한국어로 나오는 일이 많다. 서버에서 만든 문장이기 때문이다. 서버는 문장 대신 `ORDER_NOT_FOUND` 같은 코드를 보내고, 화면이 그 코드에 맞는 문장을 고른다.

이메일이나 문자처럼 서버가 직접 보내는 글은 받는 사람의 언어로 만들어야 한다. 요청을 보낸 사람의 언어와 다를 수 있으므로 사용자 정보에 언어를 저장한다.

상품 이름처럼 데이터로 들어 있는 글도 있다. 테이블에 언어별로 저장해야 하므로 일찍 정할수록 좋다.

## 글자가 길어진다

"저장"은 두 글자이고 `Save changes`는 열두 글자다. 버튼의 너비를 숫자로 정해 두었다면 글자가 잘린다. 번역을 기다리지 않고 미리 확인할 수 있다. 개발할 때 모든 문장을 1.5배로 늘려 보여 주는 가짜 언어를 하나 만들어 본다. 파일로 빼지 않은 글자도 여기서 드러난다.

## 빠진 번역을 배포 전에 찾는다

```js
const keys = (obj, prefix = '') =>
  Object.entries(obj).flatMap(([key, value]) =>
    typeof value === 'object'
      ? keys(value, `${prefix}${key}.`)
      : [`${prefix}${key}`],
  )

const ko = new Set(keys(messages.ko))
const en = new Set(keys(messages.en))

const missing = [
  ...[...ko].filter((k) => !en.has(k)).map((k) => `en: ${k}`),
  ...[...en].filter((k) => !ko.has(k)).map((k) => `ko: ${k}`),
]
if (missing.length) {
  console.error(missing.join('\n'))
  process.exit(1)
}
```

빌드할 때 실행해서 한쪽에만 있는 문장이 있으면 실패하게 한다. 화면에 `files.only` 같은 열쇠가 그대로 보이는 일을 막는다.

기계 번역으로 시작해도 괜찮다. 다만 돈, 삭제, 개인정보에 관한 문장은 그 언어를 아는 사람이 읽어야 한다.

## 언제 시작할까

해외 계획이 없다면 번역까지 할 필요는 없다. 대신 나중에 비싸지는 것만 먼저 지킨다.

- 문장을 잘라서 잇지 않는다.
- 날짜와 숫자는 `Intl`에 맡긴다.
- 서버 오류는 코드로 보낸다.
- 시간은 UTC로 저장한다.

이 네 가지는 한국어만 쓰는 서비스에도 도움이 되고, 언어를 더하는 날 가장 오래 걸릴 일을 없애 준다.
