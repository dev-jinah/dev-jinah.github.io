---
title: "Fixing a double-encoded URL"
description: "A landing URL kept growing because it was encoded again and again. How I encode only when it is needed."
category: java-spring
date: 2026-01-13
origin: ["https://it1jina.tistory.com/286"]
---

Some of our landing URLs were becoming strangely long and broken. The cause was double encoding: a URL that was already encoded was being encoded again.

## The problem

The URL should have looked like this.

```text
https://landing.example.com/?da_ref=BASE64_VALUE=
```

After our URL builder ran, it looked like this.

```text
https://landing.example.com/?da_ref=BASE64_VALUE2525252525253D
&mo_source=...
&mo_medium=...
&mo_campaign=...
&mo_content=...%2F...%3D%3D
```

A run of `252525...` is the usual sign. It appears when `%` is encoded as `%25` several times.

## The cause

Base64 values and tracking parameters often contain `=`, `/` or `+`.

- The first encoding turns `=` into `%3D`.
- Encoding again turns `%` into `%25`, giving `%253D`.
- Once more gives `%25253D`, and so on.

`UriComponentsBuilder` can do either of these.

- `encode()` encodes the URL, including values that are already encoded.
- `build(true)` treats the values as already encoded and leaves them alone.

We were calling `encode()` on URLs that did not need it.

## The fix

I split the URLs into three cases.

| URL | What to do |
| --- | --- |
| Already contains `%XX` | Keep the values with `build(true)` |
| Contains spaces or non-ASCII characters | Use `encode()` |
| Plain ASCII | Return it unchanged |

```java
private static String encodeUrl(String url) {
    if (url == null || url.isEmpty()) {
        return url;
    }

    try {
        // 1. Already encoded: do not encode again
        if (url.contains("%")) {
            return UriComponentsBuilder
                    .fromUriString(url)
                    .build(true)
                    .toUriString();
        }

        // 2. Look for characters that need encoding
        boolean needsEncoding = false;
        for (char c : url.toCharArray()) {
            if (c > 127 || c == ' ') {
                needsEncoding = true;
                break;
            }
        }

        if (needsEncoding) {
            return UriComponentsBuilder
                    .fromUriString(url)
                    .encode()
                    .toUriString();
        }

        // 3. Nothing to encode
        return url;
    } catch (Exception e) {
        // Return the original if it cannot be parsed
        return url;
    }
}
```

## Checking the result

A URL with Korean characters is encoded once.

```text
https://shop.example.com/product/상품명-옵션/123
→ https://shop.example.com/product/%EC%83%81%ED%92%88%EB%AA%85-%EC%98%B5%EC%85%98/123
```

A URL that already contains `%2F` or `%3D` keeps its values, and `%25` no longer piles up.

If your code builds URLs, adds tracking parameters or redirects to outside pages, check how many times each value gets encoded. Once is enough.
