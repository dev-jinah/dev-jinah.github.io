---
title: "Is a translation file enough? Preparing a screen for more languages"
description: "Moving text into a file is only the start. Word order, plurals, dates, length and server errors all need a decision early on."
category: frontend
date: 2019-07-01
updated: 2027-01-01
period: half
---

You have a screen in Korean and need to add English. It sounds simple: find the text, move it to a file and have it translated. Once you begin, moving the text turns out to be the easy part.

## Do not build sentences from pieces

```js
// Do not do this
const text = count + t('files') + t('deleted')
```

It may look fine in Korean, but in English the order is wrong. Every language orders words differently, so translate whole sentences.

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

English changes for one and for many. Russian even differs between three and five. That is why you use the plural feature from the start, although Korean alone does not seem to need it.

## Do not translate dates and numbers

```js
const date = new Intl.DateTimeFormat(locale, {
  dateStyle: 'medium',
  timeZone: 'Asia/Seoul',
}).format(new Date(order.createdAt))

const amount = new Intl.NumberFormat(locale).format(1234567.5)
```

I printed the same date and number for four regions.

| | Date | Number |
|---|---|---|
| Korean | 2019. 7. 4. | 1,234,567.5 |
| English (US) | Jul 4, 2019 | 1,234,567.5 |
| English (UK) | 4 Jul 2019 | 1,234,567.5 |
| German | 04.07.2019 | 1.234.567,5 |

Write `07/04/2019` yourself, and it is July 4 in the US and April 7 in the UK. In German the comma and the point swap roles. The browser already knows these rules, so do not write your own.

Language and time zone are separate matters. Someone who reads English may be in Seoul. Store UTC on the server, and decide separately which time zone to show.

## Sentences that come from the server

Often everything is in English except the error messages, because the server wrote those. Have the server send a code such as `ORDER_NOT_FOUND`, and let the screen choose the sentence.

Email and text messages sent by the server should be in the receiver's language. That may differ from the language of whoever triggered them, so store a language for each user.

Some text is data, such as product names. It belongs in a table with one row per language and not in a translation file. The earlier you decide this, the better.

## Text gets longer

The Korean word for "Save" has two characters, and `Save changes` has twelve. If a button has a fixed width, the text is cut off. You can check this before any translation exists. Add a fake language during development that makes every sentence one and a half times longer. It also reveals text you forgot to move into the file.

## Find missing translations before you deploy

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

Run this in the build and fail if a sentence exists on one side only. It keeps raw keys such as `files.only` off the screen.

Starting with machine translation is fine. For sentences about money, deletion and personal data, have someone who knows the language read them.

## When to start

If you have no plans abroad, you do not need translations. Just protect the things that become expensive later.

- Never build sentences from pieces.
- Leave dates and numbers to `Intl`.
- Send server errors as codes.
- Store time in UTC.

All four help a service in a single language too, and they remove the slowest work from the day you add another.
