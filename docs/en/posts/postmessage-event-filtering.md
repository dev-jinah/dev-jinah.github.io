---
title: "Why refreshing the page showed a payment error: filtering postMessage"
description: "Our code treated every message event as a payment result. How I fixed it by checking origin, source and type."
category: frontend
date: 2026-04-09
featured: true
origin: ["https://velog.io/@jahappy/%EC%83%88%EB%A1%9C%EA%B3%A0%EC%B9%A8-%ED%96%88%EB%8A%94%EB%8D%B0-%EB%AF%B8%ED%99%95%EC%9D%B8-%EC%98%A4%EB%A5%98-%EB%9C%A8%EB%8A%94-%EC%9D%B4%EC%9C%A0"]
---

Refreshing our payment page sometimes opened a popup that said "An unknown error occurred." I first suspected the API response. The cause turned out to be how the front end handled events.

## Where it started

```javascript
window.addEventListener("message", paymentMessageEvent)
```

This line receives every `message` event that reaches the window, with no restriction.

## Why that was a problem

`message` events are far more common than you might expect. They can come from:

- messages passed to and from an `iframe`
- browser extensions
- external scripts that run when the page is refreshed

We were sending all of them through the payment logic.

## The condition that never worked

There was a check, but it was written incorrectly.

```javascript
// Intent: return (ignore) unless the type is kcp
if (!t.data.type == "kcp") return;
```

JavaScript evaluates `!t.data.type` first, which gives `true` or `false`. It then compares that value with `"kcp"`. The comparison is never true, so the function never returned early.

This is what happened on a refresh:

1. The page is refreshed.
2. A `message` that has nothing to do with payment arrives.
3. It passes the broken filter, and the payment logic runs.
4. There is no payment result in the message.
5. The user sees "An unknown error occurred."

## The fix

A `postMessage` handler should check three things.

```javascript
const paymentMessageEvent = (event) => {
  // 1. Where did it come from?
  if (event.origin !== EXPECTED_ORIGIN) return;

  // 2. Which window sent it?
  if (event.source !== iframe.contentWindow) return;

  // 3. Is it the type we want?
  if (event.data?.type !== "kcp") return;

  // payment logic
};
```

- **Origin:** the message comes from a domain we allow.
- **Source:** it was sent by our payment `iframe` and not by another window.
- **Type:** the type matches exactly, compared with `!==`.

## What I learned

It looked like a refresh problem, but the real cause was loose event filtering. Any handler registered with `window.addEventListener("message")` needs these checks. I am also more careful now about where I put `!` in a condition.
