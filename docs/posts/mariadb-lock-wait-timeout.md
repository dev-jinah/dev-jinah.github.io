---
title: "MariaDB Lock Wait Timeout 개선: 전역 동기화에서 행 단위 잠금으로"
description: 한 계정의 락 대기가 모든 계정의 발송을 멈추게 했다. synchronized를 걷어내고 계정 행만 잠그도록 바꾼 과정.
category: database
date: 2026-07-26
updated: 2027-01-01
featured: true
origin: ["https://velog.io/@jahappy/MariaDB-Lock-Wait-Timeout-%EA%B0%9C%EC%84%A0-%EC%A0%84%EC%97%AD-%EB%8F%99%EA%B8%B0%ED%99%94%EC%97%90%EC%84%9C-%ED%96%89-%EB%8B%A8%EC%9C%84-%EC%9E%A0%EA%B8%88%EC%9C%BC%EB%A1%9C"]
---

메시지 발송 배치에서 충전금과 포인트를 차감하던 중 MariaDB의 `Lock wait timeout` 오류가 발생했다.

시작은 특정 계정의 데이터 갱신이 늦어진 것이었지만 영향은 그 계정에서 끝나지 않았다. 애플리케이션에 걸린 전역 동기화 때문에 다른 계정의 요청까지 함께 기다렸고, 전체 발송이 느려졌다.

## 원인

### DB 행 락 대기

여러 트랜잭션이 같은 계정을 동시에 갱신하면 데이터베이스는 그 행에 잠금을 건다. 먼저 잠근 트랜잭션이 커밋하지 않으면 뒤따라온 트랜잭션은 기다리고, 제한 시간을 넘기면 다음 오류가 난다.

```text
Lock wait timeout exceeded; try restarting transaction
```

### synchronized가 영향을 키웠다

충전금 차감 메서드에는 `synchronized`가 붙어 있었다.

```java
public synchronized void deductBalance(...) {
    // 계정 조회
    // 충전금 및 포인트 차감
    // 사용 이력 저장
}
```

인스턴스 메서드의 `synchronized`는 같은 객체를 쓰는 요청을 한 번에 하나만 통과시킨다. 한 요청이 DB 락을 기다리는 동안에도 JVM 모니터를 쥐고 있으니, 계정이 다른 요청도 메서드에 들어가지 못했다.

```text
특정 계정의 DB 행 락 대기
  → synchronized 모니터를 오래 점유
  → 다른 계정의 요청도 진입하지 못함
  → 전체 처리량 감소
```

## 개선

목표는 네 가지로 잡았다.

1. 서로 다른 계정은 병렬로 처리한다.
2. 같은 계정만 순서대로 처리한다.
3. 애플리케이션 인스턴스가 여러 대여도 동시성을 제어한다.
4. 락을 쥔 트랜잭션을 나중에 확인할 수 있게 진단 정보를 남긴다.

### 계정 행만 잠그기

`synchronized`를 제거하고, 트랜잭션을 시작하면 대상 계정 행부터 `FOR UPDATE`로 잠그도록 바꿨다.

```sql
SELECT account_id, balance
FROM account
WHERE account_id = ?
FOR UPDATE;
```

```java
@Transactional
public void deductBalance(Long accountId, BigDecimal amount) {
    Account account = accountMapper.selectAccountForUpdate(accountId);
    validateBalance(account, amount);

    accountMapper.updateBalance(accountId, amount);
    usageHistoryMapper.insertHistory(accountId, amount);
}
```

이제 같은 계정의 요청만 순서를 기다린다.

```text
계정 A 요청 1 ── 잠금 ── 차감 ── 커밋
계정 A 요청 2 ── 대기 ───────── 실행
계정 B 요청 1 ── 다른 행 잠금 ── 동시에 실행
```

행 락은 JVM에 묶이지 않으므로 인스턴스가 여러 대여도 데이터베이스를 기준으로 제어된다.

### 잠금 순서 맞추기

계정 잔액은 차감뿐 아니라 환불, 추가 과금, 포인트 만료에서도 바뀐다. 처리마다 잠그는 순서가 다르면 데드락이 생긴다.

```text
트랜잭션 1: 계정 행 → 이력
트랜잭션 2: 이력 → 계정 행
```

그래서 잔액을 바꾸는 모든 경로가 계정 행을 먼저 잠그도록 통일했다. 일부만 바꾸면 남은 경로와 만나 데드락이 그대로 생길 수 있다.

### 락 대기 시간 기록하기

오류가 나기 전에도 대기가 늘어나는지 볼 수 있도록, 기준 시간을 넘긴 잠금은 경고 로그로 남겼다.

```java
long start = System.nanoTime();
Account account = accountMapper.selectAccountForUpdate(accountId);
long waitMillis = TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - start);

if (waitMillis >= LOCK_WAIT_WARNING_MILLIS) {
    log.warn("Account row lock wait detected. waitMillis={}", waitMillis);
}
```

타임아웃이나 데드락이 발생한 시점에는 기다리는 트랜잭션과 락을 쥔 트랜잭션, 시작 시각, 대기 중인 쿼리를 함께 수집했다. 진단 쿼리가 업무 처리를 방해하지 않도록 별도 스레드에서 짧은 타임아웃으로 실행하고, 실패해도 업무 예외로 번지지 않게 했다.

## 전후 비교

| 구분 | 변경 전 | 변경 후 |
| --- | --- | --- |
| 잠금 범위 | 메서드 전체 (JVM) | 계정 행 (DB) |
| 같은 계정 | 순서대로 처리 | 순서대로 처리 |
| 다른 계정 | 함께 대기 | 병렬 처리 |
| 여러 인스턴스 | JVM마다 따로 제어 | DB 기준으로 제어 |
| 장애 분석 | 타임아웃 사실만 확인 | 락을 쥔 트랜잭션까지 확인 |

## 2027년에 덧붙이는 내용

처음 글을 쓴 뒤 다시 읽으며 빠뜨린 점을 보충한다.

**잔액은 잠그는 쿼리에서 함께 읽는다.** 처음 글에서는 `FOR UPDATE`로 잠근 다음 일반 `SELECT`로 잔액을 다시 읽었다. 기본 격리 수준인 `REPEATABLE READ`에서는 트랜잭션 앞부분에 다른 조회가 하나라도 있으면, 일반 `SELECT`가 잠금을 얻기 전의 스냅샷을 읽을 수 있다. 위 코드처럼 잠금 읽기 한 번으로 잔액까지 가져오면 이 문제를 피할 수 있다.

**타임아웃이 나면 트랜잭션 전체를 롤백한다.** InnoDB는 기본 설정에서 락 대기 타임아웃이 나면 마지막 문장만 롤백한다(`innodb_rollback_on_timeout=OFF`). 예외를 잡고 계속 진행하면 앞선 변경만 커밋될 수 있다. Spring의 `@Transactional`은 런타임 예외가 밖으로 나가야 전체를 롤백하므로, 중간에서 예외를 삼키지 않아야 한다.

**기다리는 시간은 쿼리마다 정할 수 있다.** MariaDB는 `SELECT ... FOR UPDATE WAIT 3`이나 `NOWAIT`를 지원한다. 전역 설정인 `innodb_lock_wait_timeout`을 바꾸지 않고도 이 경로만 빨리 실패시킬 수 있다.

**조건 컬럼에 인덱스가 있어야 한다.** InnoDB는 조건에 맞는 행만 잠그는 것이 아니라 검색하며 지나간 인덱스 레코드를 잠근다. 인덱스가 없으면 행 단위 잠금이 사실상 테이블 전체 잠금에 가까워진다.

## 확인한 시나리오

- 같은 계정에 차감 요청이 동시에 들어올 때
- 다른 계정의 요청이 동시에 들어올 때
- 차감과 환불이 겹칠 때
- 트랜잭션이 실패하면 잔액과 이력이 함께 롤백되는지

동시성 테스트에서는 오류가 없다는 것만으로 부족하다. 마지막 잔액과 이력의 합계가 맞는지도 확인해야 한다.

## 참고 자료

- [MariaDB: WAIT and NOWAIT](https://mariadb.com/kb/en/wait-and-nowait/)
- [MariaDB: InnoDB Lock Modes](https://mariadb.com/kb/en/innodb-lock-modes/)
- [MySQL: Locks Set by Different SQL Statements in InnoDB](https://dev.mysql.com/doc/en/innodb-locks-set.html)
