---
title: "Why a CDN is fast, and why it sometimes shows old files"
description: "Cache keys, Cache-Control and what to do after a deployment, using CloudFront as the example."
category: infra
date: 2023-02-08
updated: 2027-01-01
origin: ["https://it1jina.tistory.com/256", "https://it1jina.tistory.com/257", "https://it1jina.tistory.com/277"]
---

My 2023 notes explain that a CDN makes a site faster. Once you use one, a different question comes up more often. I deployed, so why do I still see the old page? This post starts there.

## What a CDN does

```text
first user:   browser → edge server (no copy) → origin server
second user:  browser → edge server (has a copy)
```

To avoid a trip from Seoul to the United States, keep a copy nearby. It also takes load off the origin.

My notes make it sound as if a CDN is only for images and video. Even an API that cannot be cached may get faster. The user connects to a nearby edge server, and the edge reuses a connection it already has with the origin.

## Which requests count as the same?

An edge server finds a stored file by its **cache key**. By default that is the domain and path. You can add query strings, headers or cookies.

- Add too much, and almost every request is new, so the cache is useless.
- Add too little, and people see the wrong thing. If the response depends on language and language is not in the key, a Korean user may get the English page.

The most dangerous mistake is caching a logged-in user's response, because it may be sent to someone else. For anything personal, use this.

```text
Cache-Control: private, no-store
```

## I deployed, but the old page is still there

A Vue build puts a value made from the content into each file name.

```text
index.html
assets/index-B3x9kQ2a.js
```

Treat the two kinds of file differently, and the problem goes away.

| File | Setting | Reason |
| --- | --- | --- |
| `assets/*` | `public, max-age=31536000, immutable` | New content means a new name |
| `index.html` | `no-cache` | Check for a new version every time |

`no-cache` is easy to misread. It means the file may be stored, but must be checked with the origin before use. To prevent storing, use `no-store`.

```bash
aws s3 sync dist/assets s3://example-web/assets \
  --cache-control "public,max-age=31536000,immutable"
aws s3 cp dist/index.html s3://example-web/index.html \
  --cache-control "no-cache"
```

The order matters. If the new `index.html` goes up first, it asks for files that are not there yet. Do not delete the old `assets` right away either. Someone with the page already open may still request them.

If you need to remove something quickly, use an invalidation.

```bash
aws cloudfront create-invalidation --distribution-id EXAMPLE --paths "/index.html"
```

This clears only the edge servers. Files saved in a user's browser stay where they are.

## Do not leave S3 open

If S3 sits behind CloudFront but the bucket is public, people can go around the CDN. With **origin access control (OAC)**, only CloudFront can read the bucket. Older tutorials use OAI. AWS now recommends OAC.

To use your own domain, create the certificate with ACM in **us-east-1 (N. Virginia)**. A certificate made in the Seoul region will not appear in CloudFront.

## Check whether it was cached

```bash
curl -sI https://www.example.com/assets/index-B3x9kQ2a.js
```

```text
cache-control: public,max-age=31536000,immutable
x-cache: Hit from cloudfront
age: 5230
```

`Hit` means the edge answered, and `Miss` means the request went to the origin. `age` is how long the file has been in the cache. When a page looks wrong, read these three lines before you suspect the code.

## Running code at the edge

In March 2023 I wrote that studying the edge cloud requires IoT, big data and deep learning. A web developer can start with something much smaller: running a short piece of code close to the user.

| | CloudFront Functions | Lambda@Edge |
| --- | --- | --- |
| Good for | Rewriting URLs, adding headers, simple checks | Calling other services, longer work |
| Run time | Very short | Up to 5 or 30 seconds, depending on where it runs |
| Language | JavaScript | Node.js, Python |

Not everything belongs at the edge. If your database is in Seoul, code running in New York still has to travel to Seoul. It works best when no data is needed, or when a copy is close by.

## References

- [CloudFront: restricting access to an S3 origin](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-restricting-access-to-s3.html)
- [MDN: HTTP caching](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Caching)
