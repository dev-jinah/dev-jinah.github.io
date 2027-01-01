---
title: "분산 저장소 선택 가이드: etcd와 Redis"
description: "일관성이 먼저인지 속도가 먼저인지에 따라 고르는 기준."
category: infra
date: 2026-01-20
koOnly: true
origin: ["https://velog.io/@jahappy/Backend-%EB%B6%84%EC%82%B0-%EC%A0%80%EC%9E%A5%EC%86%8C-%EC%84%A0%ED%83%9D-%EA%B0%80%EC%9D%B4%EB%93%9C-etcd-vs-Redis-%EC%84%B1%EB%8A%A5%EA%B3%BC-%EC%9D%BC%EA%B4%80%EC%84%B1-%EC%82%AC%EC%9D%B4%EC%9D%98-%EC%84%A0%ED%83%9D"]
---

시스템 아키텍처를 설계하다 보면 "키-값(Key-Value) 저장소"가 필요한 기점이 옵니다. 예전에는 `etcd`의 Java 연동에 대해 다뤘었는데요. 시간이 흐르며 다양한 프로젝트를 경험해 보니, 환경에 따라 `etcd`보다 `Redis`가 훨씬 매력적인 선택지가 되는 경우가 많았습니다.

특히 "무조건적인 속도"와 "복잡한 자료구조"가 필요한 상황이라면 정답은 **Redis**에 가깝습니다. 오늘은 프로 개발자의 관점에서 이 두 저장소의 깊이 있는 차이점을 정리해 보겠습니다.

## 1. etcd와 Redis, 무엇이 다른가?

두 기술은 비슷해 보이지만 설계 철학(Design Philosophy) 자체가 완전히 반대 지점에 있습니다.

| 특성 | etcd (The Brain) | Redis (The Muscle) |
| --- | --- | --- |
| **핵심 가치** | 강력한 일관성(Consistency) | 극강의 성능(Performance) |
| **데이터 모델** | 평면 K-V (v3 기준, 접두사로 범위 조회) | 다양한 자료구조 (Hash, Set, List 등) |
| **저장 메커니즘** | 메모리 + 디스크 동기화 (Raft) | 인메모리 (In-Memory) |
| **처리량** | 수천 TPS (안정성 중심) | 수십만 TPS (속도 중심) |

## 2. 왜 Redis가 더 적합했을까?

### 압도적인 성능 (Latency & Throughput)

`etcd`는 데이터를 쓸 때마다 Raft 알고리즘을 통해 클러스터 노드 간 합의를 거치고, 데이터 안정성을 위해 디스크에 강제로 기록(Fsync)합니다. 이는 데이터의 유실을 막아주지만, 초당 처리량(TPS)에는 구조적인 한계가 있습니다.

반면, Redis는 모든 작업을 메모리에서 처리합니다. 디스크 I/O 병목이 없기 때문에 `etcd` 대비 압도적인 응답 속도를 제공합니다. 0.1ms 단위의 레이턴시가 중요한 실시간 서비스라면 Redis는 필수적인 선택입니다.

### 개발 생산성을 높이는 풍부한 자료구조

`etcd`는 단순히 문자열을 저장하고 관리하는 데 집중합니다. 하지만 실제 비즈니스 로직은 그보다 복잡하죠. Redis는 단순 K-V를 넘어선 데이터 모델을 제공합니다.

- Sorted Sets: 랭킹 시스템이나 실시간 타임라인 구현 시 DB 부하를 획기적으로 줄여줍니다.
- Hashes: 사용자 프로필처럼 필드가 많은 객체 데이터를 효율적으로 관리합니다.
- Lists / Streams: 메시지 큐나 로그 수집기로 즉시 활용 가능합니다.

이러한 자료구조를 애플리케이션 레벨에서 구현하려면 복잡한 코드가 필요하지만, Redis를 쓰면 명령어 하나로 해결됩니다.

## 3. Java 개발자를 위한 선택: Lettuce vs Redisson

Java 진영에서는 `etcd`보다 `Redis` 관련 라이브러리 생태계가 훨씬 강력합니다.

1. Lettuce: Netty 기반의 고성능 비동기 클라이언트입니다. Spring Boot의 기본 라이브러리로 채택될 만큼 안정성이 검증되었습니다.
2. Redisson: 단순 저장소를 넘어 Java의 `Map`, `Lock`, `Queue` 인터페이스를 그대로 Redis와 연동해 줍니다. 특히 분산 락(Distributed Lock) 구현 시 복잡한 로직 없이 아주 직관적인 코드를 짤 수 있습니다.

```java
// Redisson을 이용한 초간단 분산 락 예시
RLock lock = redisson.getLock("orderLock");
try {
    // 10초 동안 락 획득 시도, 1초 동안만 락 유지
    if (lock.tryLock(10, 1, TimeUnit.SECONDS)) {
        // 비즈니스 로직 수행 (초고속 성능 보장)
    }
} catch (InterruptedException e) {
    Thread.currentThread().interrupt();
} finally {
    if (lock.isHeldByCurrentThread()) {
        lock.unlock();
    }
}
```

## 4. 최종 요약: 어떤 저장소를 선택해야 할까?

기술 선택에 '은 탄환(Silver Bullet)'은 없습니다. 하지만 기준은 명확합니다.

- etcd를 선택해야 할 때: 시스템 설정값이나 리더 선출 정보처럼, 데이터 양은 적지만 **절대 틀려서는 안 되는** 핵심 정보를 관리할 때.
- Redis를 선택해야 할 때: 세션 관리, 실시간 캐싱, 랭킹처럼 **빠른 처리 속도**와 **유연한 데이터 모델링**이 서비스 성능을 좌우할 때.

속도와 확장성이 최우선이라면, Redis는 그 어떤 도구보다 강력한 무기가 될 것입니다.
