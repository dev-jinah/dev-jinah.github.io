---
title: "Handling image URLs without a file extension"
description: "Check the URL, then Content-Type, then the magic bytes. Never just add .jpg."
category: java-spring
date: 2026-01-29
origin: ["https://velog.io/@jahappy/%ED%99%95%EC%9E%A5%EC%9E%90-%EC%97%86%EB%8A%94-%EC%9D%B4%EB%AF%B8%EC%A7%80-URL-%EC%B2%98%EB%A6%AC%ED%95%98%EA%B8%B0"]
---

If you collect images from other sites or use them in messages, you will meet URLs with no `.jpg` or `.png` at the end. A browser shows them without trouble. A server, a CDN or a messaging platform may refuse them.

## Why not just add .jpg?

- The image may be a PNG or WebP.
- The changed URL may not exist and return 404.
- A messaging platform may reject it when the MIME type does not match.

So I never change the URL string. I find out what the image is.

## Three checks, cheapest first

1. Look for an extension in the URL.
2. If there is none, read the `Content-Type` header.
3. If that does not help, read the first bytes of the file.

### 1. The URL

```java
private String extractExtensionFromUrl(String imageUrl) {
    // Remove the query string
    String urlPath = imageUrl;
    int queryIndex = urlPath.indexOf('?');
    if (queryIndex > 0) {
        urlPath = urlPath.substring(0, queryIndex);
    }

    int lastDotIndex = urlPath.lastIndexOf('.');
    int lastSlashIndex = urlPath.lastIndexOf('/');

    if (lastDotIndex < 0 || lastDotIndex < lastSlashIndex) {
        return null;
    }

    String extension = urlPath.substring(lastDotIndex).toLowerCase();

    if (extension.matches("\\.(jpg|jpeg|png|gif|bmp|webp)")) {
        return extension;
    }

    return null;
}
```

Only a dot after the last slash counts, so the dot in the domain name is ignored. Anything outside the list of known image types is ignored too.

### 2. The Content-Type header

A `HEAD` request returns the headers without downloading the image.

```java
conn.setRequestMethod("HEAD");
```

Some servers do not support `HEAD`, so I try again with `GET` if it fails.

```java
private static final Map<String, String> CONTENT_TYPE_TO_EXTENSION = Map.of(
    "image/jpeg", ".jpg",
    "image/jpg", ".jpg",
    "image/png", ".png",
    "image/gif", ".gif",
    "image/bmp", ".bmp",
    "image/webp", ".webp"
);
```

The header can include extra values, as in `image/jpeg; charset=utf-8`. Split it at `;` before comparing.

### 3. The magic bytes

If the header is missing or wrong, the file itself can tell you. Most image formats start with a fixed signature in the first 12 bytes.

| Format | First bytes |
| --- | --- |
| JPEG | `FF D8 FF` |
| PNG | `89 50 4E 47` |
| GIF | `47 49 46 38` |
| BMP | `42 4D` |
| WebP | `52 49 46 46` ... `57 45 42 50` |

This still works when a server or proxy sends the wrong `Content-Type`.

## Then store it properly

Once the format is known, I save the image in our own storage with the right extension and use that URL from then on. The original URL is never edited.

It may look like a lot of work for a missing extension. When you send images in bulk, though, one wrong assumption can turn into many failed messages.
