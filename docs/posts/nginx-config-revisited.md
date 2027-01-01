---
title: "Nginx 기본 설정 다시 보기: 단순 서버에서 리버스 프록시로"
description: "2022년에 정리한 설정을 왜 그렇게 쓰는지 중심으로 다시 썼다."
category: infra
date: 2026-02-02
koOnly: true
origin: ["https://velog.io/@jahappy/Nginx-%EA%B8%B0%EB%B3%B8-%EC%84%A4%EC%A0%95%EC%9D%98-%EC%9E%AC%EA%B5%AC%EC%84%B1-%EB%8B%A8%EC%88%9C-%EC%84%9C%EB%B2%84%EC%97%90%EC%84%9C-%EA%B3%A0%EC%84%B1%EB%8A%A5-%ED%94%84%EB%A1%9D%EC%8B%9C%EB%A1%9C"]
---

과거 2022년에 정리했던 Nginx 설정을 다시 들여다봅니다. 당시에는 단순한 '설정법'에 집중했다면, 프로 개발자가 된 지금은 '왜 이렇게 설정해야 하는가'라는 아키텍처적 관점과 '보안 및 성능 최적화' 측면에서 내용을 재구성해 보았습니다.

### 1. Nginx: 왜 여전히 Nginx인가?

Nginx는 단순한 웹 서버를 넘어 **Event-Driven 아키텍처**를 기반으로 한 고성능 리버스 프록시입니다. Apache의 Thread 기반 모델과 달리, 적은 메모리로도 수만 개의 동시 접속을 효율적으로 처리합니다. 현대의 MSA(Microservices Architecture)에서 Nginx는 단순 전달자가 아닌 Gateway의 핵심 역할을 수행합니다.

### 2. 핵심 설정 파일 구조 (nginx.conf)

Nginx의 설정은 계층 구조를 가집니다. 각 블록의 의미를 정확히 파악하는 것이 운영의 핵심입니다.

### Core & Events (시스템 최적화)

```nginx
# 실행 권한: 보안상 root가 아닌 별도 계정(nginx) 사용
user  nginx; 

# 프로세스 수: CPU 코어 수에 맞게 'auto' 권한 권장 (멀티코어 활용 극대화)
worker_processes  auto; 

error_log  /var/log/nginx/error.log warn;
pid        /var/run/nginx.pid;

events {
    # 한 프로세스당 처리 가능한 커넥션. 'worker_processes * worker_connections'가 총 수용량
    worker_connections  1024; 
    # 여러 커넥션을 한 번에 수락할지 결정 (성능 향상)
    multi_accept on;
}
```

### HTTP Block (웹 서비스 공통 설정)

```nginx
http {
    include       /etc/nginx/mime.types;
    default_type  application/octet-stream;

    # 보안 최적화: 헤더에서 Nginx 버전을 숨겨 불필요한 정보 노출 방지
    server_tokens off;

    # 성능 최적화: Zero-copy 방식을 사용하여 데이터 전송 효율 증대
    sendfile        on;
    tcp_nopush      on; # 작은 패킷들을 묶어서 전송
    
    keepalive_timeout  65;

    # Upstream: 로드 밸런싱의 핵심. WAS(Docker/K8s) 그룹 정의
    upstream docker-server { 
        server server:8080 max_fails=3 fail_timeout=30s;
    }

    # Logging: 데이터 분석을 위한 포맷 정의
    log_format  main  '$remote_addr - $remote_user [$time_local] "$request" '
                      '$status $body_bytes_sent "$http_referer" '
                      '"$http_user_agent" "$http_x_forwarded_for"';
    access_log  /var/log/nginx/access.log  main;

    # Virtual Host 설정
    server {
        listen 80;
        server_name localhost;

        # Static Contents 처리
        location / {
            root /usr/share/nginx/html;
            index index.html;
            try_files $uri $uri/ /index.html =404;
        }

        # Reverse Proxy (API 요청)
        location /api {
            proxy_pass         http://docker-server;
            proxy_set_header   Host $host;
            proxy_set_header   X-Real-IP $remote_addr;
            proxy_set_header   X-Forwarded-For $proxy_add_x_forwarded_for;
            proxy_set_header   X-Forwarded-Proto $scheme;
        }

        # WebSocket Support: 현대 웹 필수 설정 (실시간 모니터링 대응)
        location /socket {
            proxy_http_version 1.1;
            proxy_set_header Upgrade $http_upgrade;
            proxy_set_header Connection "upgrade";
            proxy_pass http://docker-server;
        }
    }
}
```

### 3. 설정 시 유의할 점

1. **설정의 모듈화**: `nginx.conf` 한곳에 모든 설정을 넣지 마세요. `/etc/nginx/conf.d/*.conf`를 활용해 도메인별, 기능별로 파일을 분리 관리하는 것이 유지보수의 기본입니다.
2. 보안(Hardening): `server_tokens off;`는 기본 중의 기본입니다. 더 나아가 `Content-Security-Policy`와 같은 보안 헤더를 `add_header`로 추가하여 보안성을 강화해야 합니다.
3. **로그 모니터링**: 로그 파일 경로는 `/var/log/nginx/`에 고정되어 있지만, 실무에서는 **ELK Stack**이나 **Grafana Loki**로 전송하여 실시간 모니터링 체계를 구축하는 것이 중요합니다.
4. **Graceful Reload**: 설정 변경 후에는 반드시 `nginx -t`로 문법 검사를 수행하고, `nginx -s reload`를 통해 무중단으로 설정을 적용하세요.

### 참고 리소스

- [Nginx Official Documentation](https://nginx.org/en/docs/)

2022년의 나는 기능을 구현하는 데 급급했다면, 2026년의 나는 이 서버가 버틸 트래픽과 보안 사고를 먼저 고민하게 되었습니다. 지식은 축적되는 것이 아니라, 매순간 재구성되어야 함을 다시금 깨닫습니다.

단순히 서버를 띄우는 것을 넘어, 트래픽을 효율적으로 제어하고 보안을 고려하는 설계자가 되는 과정은 끝이 없는 것 같습니다. 이 정리글이 누군가의 인프라 구축에 작은 가이드가 되길 바랍니다.
