---
title: "Revisiting my Nginx configuration"
description: "I wrote down how to set up Nginx in 2022. This time I focus on why each setting is there."
category: infra
date: 2026-02-02
origin: ["https://velog.io/@jahappy/Nginx-%EA%B8%B0%EB%B3%B8-%EC%84%A4%EC%A0%95%EC%9D%98-%EC%9E%AC%EA%B5%AC%EC%84%B1-%EB%8B%A8%EC%88%9C-%EC%84%9C%EB%B2%84%EC%97%90%EC%84%9C-%EA%B3%A0%EC%84%B1%EB%8A%A5-%ED%94%84%EB%A1%9D%EC%8B%9C%EB%A1%9C"]
---

In 2022 I wrote a post about setting up Nginx. It explained what to type. Reading it again, I wanted to explain why.

## Why Nginx?

Nginx uses an event-driven design. A few worker processes handle many connections at once, so it needs little memory even under heavy traffic. Besides serving files, it often sits in front of applications as a reverse proxy.

## Core settings

```nginx
# Run workers as a separate user, not root
user  nginx;

# One worker per CPU core
worker_processes  auto;

error_log  /var/log/nginx/error.log warn;
pid        /var/run/nginx.pid;

events {
    # Connections per worker.
    # Rough capacity = worker_processes * worker_connections
    worker_connections  1024;
    # Accept several new connections at once
    multi_accept on;
}
```

As a reverse proxy, Nginx uses one connection to the client and another to the application, so the real number of clients is lower than that figure.

## HTTP settings

```nginx
http {
    include       /etc/nginx/mime.types;
    default_type  application/octet-stream;

    # Do not reveal the Nginx version
    server_tokens off;

    # Send files efficiently
    sendfile        on;
    tcp_nopush      on;

    keepalive_timeout  65;

    # The application servers behind Nginx
    upstream docker-server {
        server server:8080 max_fails=3 fail_timeout=30s;
    }

    log_format  main  '$remote_addr - $remote_user [$time_local] "$request" '
                      '$status $body_bytes_sent "$http_referer" '
                      '"$http_user_agent" "$http_x_forwarded_for"';
    access_log  /var/log/nginx/access.log  main;

    server {
        listen 80;
        server_name localhost;

        # Static files. Fall back to index.html for a single-page app
        location / {
            root /usr/share/nginx/html;
            index index.html;
            try_files $uri $uri/ /index.html =404;
        }

        # API requests
        location /api {
            proxy_pass         http://docker-server;
            proxy_set_header   Host $host;
            proxy_set_header   X-Real-IP $remote_addr;
            proxy_set_header   X-Forwarded-For $proxy_add_x_forwarded_for;
            proxy_set_header   X-Forwarded-Proto $scheme;
        }

        # WebSocket connections
        location /socket {
            proxy_http_version 1.1;
            proxy_set_header Upgrade $http_upgrade;
            proxy_set_header Connection "upgrade";
            proxy_pass http://docker-server;
        }
    }
}
```

## Things worth getting right

1. **Split the files.** Keep one file per site or feature in `/etc/nginx/conf.d/`, so a change stays small.
2. **Add security headers.** `server_tokens off` is only a start. Consider headers such as `Content-Security-Policy`.
3. **Send the logs somewhere.** Logs on one server are easy to lose. A tool such as the ELK stack or Grafana Loki makes them searchable.
4. **Reload, do not restart.** Run `nginx -t` and then `nginx -s reload`. I explain why in [Nginx: restart or reload?](./nginx-restart-vs-reload)

In 2022 I was happy once the server responded. Now I think first about how much traffic it has to handle and what it exposes.

## Reference

- [Nginx documentation](https://nginx.org/en/docs/)
