---
title: "요청 하나가 서버에 닿기까지: Route 53, ALB, 보안 그룹, Auto Scaling"
description: "따로 적어 둔 여섯 편의 AWS 필기를 요청이 지나가는 순서대로 이었다. 배포할 때 오류가 나는 이유까지 살펴본다."
category: infra
date: 2023-02-07
updated: 2027-01-01
origin: ["https://it1jina.tistory.com/252", "https://it1jina.tistory.com/253", "https://it1jina.tistory.com/254", "https://it1jina.tistory.com/255", "https://it1jina.tistory.com/264", "https://it1jina.tistory.com/265"]
---

2023년 2월 필기에는 Route 53, 로드 밸런서, 보안 그룹, Auto Scaling이 각각 다른 글에 있다. 실제로는 요청 하나가 이 모두를 차례로 지나간다. 그 순서대로 이어 본다.

```text
브라우저 → Route 53 → ALB → (보안 그룹) → EC2 여러 대
                                      └ Auto Scaling이 수를 맞춘다
```

## 1. Route 53: 주소 찾기

도메인을 로드 밸런서에 연결할 때는 **별칭(Alias) 레코드**를 쓴다. 로드 밸런서의 IP는 바뀔 수 있어서 A 레코드에 IP를 직접 적으면 안 된다. CNAME은 `example.com`처럼 앞에 아무것도 없는 도메인에는 쓸 수 없다. 별칭은 두 문제를 모두 해결한다.

필기에는 레코드를 여러 리전에 복제해 가까운 곳에서 응답한다고 적었다. 정확히는 리전마다 서버를 따로 두고, Route 53의 **지연 시간 기반 라우팅**으로 더 빠른 곳의 주소를 알려 주는 것이다. 서버를 복제해 주지는 않는다.

DNS의 기본 원리는 [DNS 서버를 직접 세워 본 글](./dns-server-then-and-now)에 적어 두었다.

## 2. ELB: 서버 고르기

필기에는 세 종류가 나온다. 지금은 이렇게 고른다.

| 종류 | 언제 |
| --- | --- |
| ALB | HTTP, HTTPS 서비스. 경로나 도메인으로 나눌 때 |
| NLB | TCP, UDP. 고정 IP가 필요하거나 연결이 아주 많을 때 |
| GWLB | 방화벽 같은 보안 장비를 통신 중간에 넣을 때 |
| CLB | 이전 세대다. 새로 만들지 않는다 |

ALB에서 HTTPS를 처리하면 인증서는 ACM이 발급하고 갱신한다. 이때 애플리케이션은 사용자의 IP 대신 ALB의 IP를 보게 된다. 원래 주소는 `X-Forwarded-For` 헤더에 있다.

```yaml
server:
  forward-headers-strategy: framework
```

이 설정은 ALB만 서버에 접속할 수 있을 때 안전하다. 누구나 직접 접속할 수 있다면 헤더를 속일 수 있다.

## 3. 보안 그룹: 들어올 수 있는 곳 정하기

필기에는 트래픽을 "차단할 수 있다"고 적었는데, 보안 그룹에는 허용 규칙만 있다. 적지 않은 것은 모두 막힌다. 특정 IP를 콕 집어 막으려면 네트워크 ACL이나 WAF를 쓴다.

보안 그룹의 진짜 장점은 IP 대신 다른 보안 그룹을 적을 수 있다는 점이다.

```text
alb-sg   인바운드 443   ← 0.0.0.0/0
app-sg   인바운드 8080  ← alb-sg
db-sg    인바운드 3306  ← app-sg
```

서버가 늘거나 IP가 바뀌어도 규칙은 그대로다. DB는 애플리케이션에서만, 애플리케이션은 ALB에서만 접속할 수 있다.

SSH 22번은 열지 않아도 된다. Systems Manager의 Session Manager를 쓰면 인바운드 포트 없이 접속하고 기록도 남는다.

## 4. Auto Scaling: 수 맞추기

최소, 최대, 원하는 수를 정하면 그 안에서 서버를 늘리고 줄인다. 처음에는 목표 추적 정책이 가장 쉽다. "평균 CPU를 50%로 유지"처럼 목표만 정하면 된다.

필기 이후 바뀐 점이 있다. 서버 설정을 담는 **시작 구성**은 2024년 10월 1일 이후 만든 계정에서는 새로 만들 수 없다. **시작 템플릿**을 써야 한다.

놓치기 쉬운 것은 상태 확인이다.

- Auto Scaling의 기본 상태 확인은 EC2가 켜져 있는지만 본다.
- 애플리케이션이 멈춰도 서버가 켜져 있으면 정상으로 본다.
- ELB 상태 확인을 함께 켜야 응답하지 않는 서버를 바꿔 준다.

서버가 뜨는 데 걸리는 시간도 생각해야 한다. 부팅과 Spring 시작에 3분이 걸린다면, 갑자기 몰린 요청은 그 3분을 기존 서버가 버텨야 한다. 이벤트처럼 시간이 정해져 있으면 미리 늘려 둔다.

## 배포할 때 오류가 나는 이유

서버를 줄이거나 바꿀 때 처리 중이던 요청이 끊기면 사용자는 502나 504를 본다. 두 가지가 맞아야 한다.

1. ALB는 빠질 서버에 새 요청을 보내지 않고 기존 요청이 끝나기를 기다린다. 대상 그룹의 등록 취소 지연이며 기본값은 300초다.
2. 애플리케이션도 종료 신호를 받으면 하던 일을 마치고 꺼져야 한다.

```yaml
server:
  shutdown: graceful
spring:
  lifecycle:
    timeout-per-shutdown-phase: 30s
```

## 막혔을 때 보는 순서

| 증상 | 먼저 볼 곳 |
| --- | --- |
| 도메인을 찾지 못한다 | `dig`, Route 53 레코드, 네임서버 위임 |
| 접속이 계속 기다리다 끊긴다 | 보안 그룹, 서브넷의 라우팅 테이블 |
| 502 | 애플리케이션이 꺼졌거나 응답 도중 연결을 끊음, keep-alive 시간이 ALB보다 짧음 |
| 503 | 대상 그룹에 등록된 서버가 없음 |
| 504 | 애플리케이션이나 DB가 너무 느림 |

증상이 어느 구간을 가리키는지 알면 찾는 시간이 크게 줄어든다.

이중화와 상태 확인의 기본은 [로드 밸런싱과 이중화](./load-balancing-and-redundancy)에서 더 다뤘다.

## 참고 자료

- [Elastic Load Balancing: HTTP 오류 해결](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-troubleshooting.html)
- [Auto Scaling: 시작 구성](https://docs.aws.amazon.com/autoscaling/latest/userguide/LaunchConfiguration.html)
