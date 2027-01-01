---
title: "Who returned that 404? The proxy or the application"
description: "When a request passes through several servers, first find out who answered. One line in the Nginx log, and a story about invisible characters."
category: infra
date: 2024-01-01
updated: 2027-01-01
period: half
---

The address definitely exists, but you get a 404. The application log shows no sign of the request. In that case, the application did not send it.

```text
browser → CDN → proxy (Nginx) → application
          404?     404?            404?
```

## Add one thing to the log

```nginx
log_format main '$host $request_uri $status '
                'upstream=$upstream_addr '
                'upstream_status=$upstream_status '
                'rt=$request_time urt=$upstream_response_time';
```

`$status` is what the user received. `$upstream_status` is what the server behind the proxy answered.

| status | upstream_status | Meaning |
| --- | --- | --- |
| 404 | 404 | The application said it does not exist |
| 404 | `-` | The proxy answered by itself. Check its configuration |
| 502 | `502` or `-` | It could not connect, or got a bad response |
| 499 | `-` | The user gave up waiting |

This line answers the first question at once, and tells you who to ask next.

## Why a proxy answers 404 by itself

- The domain is not configured, so the default server took the request.
- No path rule matched.
- The configuration was added, but only some servers have it.
- The domain contains **invisible characters**.

## They look the same

A domain copied from a document or chat can bring along a space or a zero-width character. It looks identical on screen, so you can compare it all day and find nothing.

Turn the characters into numbers in the browser console, and there it is.

```js
[...' shop.example.com\u200b'].map(c => c.codePointAt(0).toString(16))
```

The `20` at the start is a space, and the `200b` at the end is a zero-width character.

Keeping them out is better than finding them. When you save a domain, trim it, make it lower case, and allow only letters, digits, hyphens and dots. Convert international domains to Punycode first. Some characters survive `trim()`, as I describe in [the NBSP post](./nbsp-trim).

## Ask each server directly

If the page works on one refresh and fails on the next, one server may be different. Keep the domain and change only the IP address, one server at a time.

```bash
curl -sI --resolve shop.example.com:443:192.0.2.11 https://shop.example.com/products
```

There is no `hosts` file to edit, and nothing to forget to undo.

## A cached 404

If the 404 remains after you fix the cause, the CDN may have remembered it. Look at `age` and `x-cache` in the response. I cover that in [the CDN post](./cdn-and-edge).

## The order

1. Use the response headers to see whether the CDN answered.
2. Find `upstream_status` in the proxy log.
3. If it is empty, check the proxy configuration and the characters in the domain.
4. If it is 404, now open the application code.

It is tempting to start with the code you know best. Finding out who answered is almost always faster.
