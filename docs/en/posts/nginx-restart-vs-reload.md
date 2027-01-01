---
title: "Nginx: restart or reload?"
description: "One of them stops your service for a moment. The safe way to apply a configuration change."
category: infra
date: 2026-02-02
origin: ["https://velog.io/@jahappy/Nginx-%EC%9A%B4%EC%98%81-%EA%B0%80%EC%9D%B4%EB%93%9C-restart%EC%99%80-reload%EC%9D%98-%EA%B2%B0%EC%A0%95%EC%A0%81-%EC%B0%A8%EC%9D%B4"]
---

When you change the configuration of a running Nginx server, you want it to take effect without interrupting anyone. There are two ways to apply it, and in production you almost always want `reload`.

## What is the difference?

### Restart

Nginx stops completely and starts again.

- Requests fail during the short gap.
- If the new configuration has an error, Nginx does not start, and your service stays down.

### Reload

The master process keeps running and reads the new configuration. It starts new worker processes, while the old ones finish their current requests and then exit.

- Existing requests are not interrupted.
- If the configuration has an error, the reload fails and Nginx **keeps running with the old one**.

## The safe routine

Check the configuration first.

```bash
nginx -t
```

When you see `syntax is ok` and `test is successful`, apply it.

```bash
systemctl reload nginx
```

## What about front-end files?

If you only replace the build output of a React or Vue project, you do not need to touch Nginx. It reads files from the `root` directory on each request, so the next request gets the new file.

Browser caching is the thing to watch. Set `Cache-Control` so that `index.html` is checked every time, while files with a hash in their name can be cached for longer.

## Summary

| | Restart | Reload |
| --- | --- | --- |
| Downtime | A short gap | None |
| If the config is wrong | Server stays down | Old config keeps working |
| Use it for | Upgrading Nginx itself | Most configuration changes |

My habit is simple: `nginx -t` first, then `reload`.
