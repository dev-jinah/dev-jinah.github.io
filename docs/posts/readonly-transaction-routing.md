---
title: "멀쩡하던 API가 갑자기 500 에러를 낸 이유"
description: "DB 이중화 뒤 readOnly가 빠진 조회가 Master로 몰려 커넥션 풀이 고갈된 사례."
category: database
date: 2026-01-30
koOnly: true
origin: ["https://velog.io/@jahappy/%EC%A0%95%EC%83%81-%EB%8F%99%EC%9E%91%ED%95%98%EB%8D%98-API%EA%B0%80-%EA%B0%91%EC%9E%90%EA%B8%B0-500-%EC%97%90%EB%9F%AC%EA%B0%80-%EB%B0%9C%EC%83%9D%ED%95%9C-%EC%9D%B4%EC%9C%A0"]
---

### — Master/Slave DB 라우팅과 커넥션 풀 고갈 이슈 분석

운영 중이던 API에서 별다른 코드 변경 없이 갑자기 500 에러가 발생하는 이슈를 겪었습니다.  
로컬 환경에서는 정상적으로 동작했지만, 개발 서버에서만 아래와 같은 에러가 발생했습니다.

```json
{
  "errorCode": "0001",
  "errorMessage": "쿼리 실행 중 오류가 발생했습니다."
}
```

반면, 동일한 API를 로컬 환경에서 호출했을 때는 아래와 같이 정상 응답이 반환되었습니다.

```json
{
  "data": {
    "additionAmount": 0
  }
}
```

문제를 추적하던 중, 조회 메서드에 `@Transactional(readOnly = true)`를 추가하자 즉시 정상 동작하는 것을 확인할 수 있었습니다.

## 문제 상황 정리

### 로컬 환경

- 단일 DB 사용
- Master / Slave 분리 없음
- DB 라우팅 없음
- 정상 동작

### 개발 서버 환경

- Master / Slave(Read Replica) DB 이중화 구성
- `AbstractRoutingDataSource` 기반 DB 라우팅 적용
- 특정 시점부터 500 에러 발생

## DB 라우팅 구조 확인

프로젝트에서는 트랜잭션의 `readOnly` 설정 여부에 따라 Master 또는 Slave DB로 라우팅하도록 구현되어 있었습니다.

```java
@Override
protected Object determineCurrentLookupKey() {
    String domain = getDomainKey();
    if (TransactionSynchronizationManager.isCurrentTransactionReadOnly()) {
        return domain + "SlaveDS";   // readOnly = true → Slave DB
    } else {
        return domain + "MasterDS";  // readOnly = false → Master DB
    }
}
```

즉, 라우팅 기준은 다음과 같습니다.

| 트랜잭션 설정 | 라우팅 DB |
| --- | --- |
| readOnly = false | Master DB |
| readOnly = true | Slave DB |

## 문제 발생 흐름

### 에러가 발생한 경우

```text
조회 메서드 호출 (readOnly 설정 없음)
  ↓
TransactionReadOnly = false
  ↓
Master DB로 라우팅
  ↓
Master DB 커넥션 획득 실패
  ↓
500 Error ("쿼리 실행 중 오류")
```

### 정상 동작한 경우

```text
조회 메서드 호출 (@Transactional(readOnly = true))
  ↓
TransactionReadOnly = true
  ↓
Slave DB로 라우팅
  ↓
정상 조회
```

## 근본 원인: Master DB 커넥션 풀 고갈

처음에는 DB 권한이나 네트워크 문제를 의심했으나 **정상적으로 동작하던 API가 시간이 지난 후 갑자기 실패하기 시작했다는 점**에서 다른 원인을 추적하게 되었습니다.

### 원인 분석

- DB 이중화(Master/Slave) 작업이 적용됨
- 조회 전용 메서드에 `@Transactional(readOnly = true)`가 누락된 상태
- 조회 트래픽이 모두 Master DB로 집중
- 시간이 지남에 따라 Master DB 커넥션 풀 고갈
- 신규 커넥션 획득 실패 → API 500 에러 발생

`@Transactional(readOnly = true)`를 추가한 이후에는 조회 트래픽이 Slave DB로 분산되었고, 그 결과 문제가 발생하지 않게 되었습니다.

## 중요한 포인트

> 이번 이슈에서  
> `@Transactional(readOnly = true)`는 근본 원인을 직접적으로 해결했다기보다는,  
> 문제가 발생하지 않도록 구조적인 문제를 드러내지 않게 만든 트리거에 가깝다고 볼 수 있습니다.

근본 원인은 **조회 트래픽이 Master DB에 과도하게 집중된 구조**였으며,  
readOnly 설정은 해당 트래픽을 의도한 방향(Slave DB)으로 분산시키는 역할을 했습니다.

## 결론 정리

| 항목 | 내용 |
| --- | --- |
| 원인 | 조회 전용 메서드에 readOnly 트랜잭션 누락 |
| 직접 원인 | Master DB 커넥션 풀 고갈 |
| 발생 시점 | DB 이중화 적용 이후 |
| 해결 방법 | `@Transactional(readOnly = true)` 추가 |
| 로컬 환경에서 정상인 이유 | 단일 DB 환경으로 라우팅 없음 |

## 권장 사항

- 조회 전용 메서드에는 반드시 `@Transactional(readOnly = true)`를 명시하는 것이 좋습니다.
- Master/Slave 구조에서는 트랜잭션 설정이 곧 DB 라우팅 기준이 될 수 있음을 인지해야 합니다.
- “쿼리 실행 중 오류”와 같이 추상화된 에러 메시지의 경우, 반드시 실제 DB 에러 로그를 함께 확인해야 합니다.
- DB 이중화가 적용된 이후에는 기존 조회 로직에 대한 전수 점검이 필요합니다.

## 마무리

이번 이슈는 **코드 변경 없이 인프라 구조(DB 이중화)가 변경되면서 발생한 전형적인 운영 이슈**였습니다.

단순히 어노테이션 하나의 차이처럼 보일 수 있지만 실제로는 **DB 라우팅, 트랜잭션 경계, 커넥션 풀 설계**가 모두 맞물려 발생한 문제였습니다.

Master/Slave 구조를 사용하는 환경이라면 언젠가는 반드시 한 번쯤 경험하게 될 이슈라고 생각합니다.
