---
title: "배치 처리 중 발생한 MariaDB Deadlock 분석과 개선 방법"
description: "INSERT ... SELECT 중 난 데드락을 분석하고 재시도, 트랜잭션 분리, 접근 순서를 정리했다."
category: database
date: 2026-07-25
featured: true
koOnly: true
origin: ["https://velog.io/@jahappy/%EB%B0%B0%EC%B9%98-%EC%B2%98%EB%A6%AC-%EC%A4%91-%EB%B0%9C%EC%83%9D%ED%95%9C-MariaDB-Deadlock-%EB%B6%84%EC%84%9D%EA%B3%BC-%EA%B0%9C%EC%84%A0-%EB%B0%A9%EB%B2%95"]
---

## 들어가며

배치 작업에서 처리 결과를 로그 테이블로 옮기는 과정 중 일부 데이터가 정상적으로 처리되지 않는 문제가 발생했다.

애플리케이션 로그에는 다음과 같은 Spring 예외가 기록되었다.

```java
org.springframework.dao.DeadlockLoserDataAccessException
```

실제 데이터베이스에서 반환한 원인 예외는 다음과 같았다.

```text
java.sql.SQLTransactionRollbackException:
Deadlock found when trying to get lock;
try restarting transaction
```

이번 글에서는 내부 시스템을 식별할 수 있는 정보는 제외하고 다음 내용을 정리한다.

- 로그를 통해 확인된 장애 발생 지점
- 데드락이 발생할 수 있는 조건
- 추가로 확인해야 할 데이터베이스 정보
- 자동 재시도 및 트랜잭션 구조 개선 방법

## 1. Deadlock이란?

데드락은 둘 이상의 트랜잭션이 서로가 보유한 잠금이 해제되기를 기다리면서 더 이상 진행하지 못하는 상태를 의미한다.

예를 들어 다음과 같은 상황이다.

```text
Transaction A
1. 테이블 A의 데이터에 대한 Lock 획득
2. 테이블 B의 Lock 해제를 기다림

Transaction B
1. 테이블 B의 데이터에 대한 Lock 획득
2. 테이블 A의 Lock 해제를 기다림
```

두 트랜잭션이 서로를 기다리기 때문에 어느 쪽도 작업을 완료할 수 없다.

```text
Transaction A → Transaction B 대기
Transaction B → Transaction A 대기
```

InnoDB는 이러한 순환 대기 상태를 감지하면 관련 트랜잭션 중 하나를 선택해 롤백한다.

애플리케이션에서는 롤백된 트랜잭션의 DB 예외가 Spring의 데이터 접근 예외로 변환되어 전달될 수 있다.

## 2. 장애 발생 위치

예외 스택을 분석한 결과, 처리 대상 데이터를 로그 테이블에 적재하는 SQL을 수행하던 중 데드락이 발생했다.

문제가 발생한 SQL은 단순한 단건 INSERT가 아닌 다음과 같은 `INSERT ... SELECT` 형태였다.

```sql
INSERT INTO result_log (...)
SELECT ...
FROM processing_target
WHERE request_key = ?;
```

전체 처리 흐름은 다음과 같았다.

```text
배치 실행
→ 처리 대상 조회
→ 결과 로그 적재
→ INSERT ... SELECT 실행
→ MariaDB Deadlock 감지
→ 현재 트랜잭션 롤백
```

로그를 통해 확실하게 확인된 내용은 다음과 같다.

1. 결과 로그를 적재하는 SQL 실행 중 예외가 발생했다.
2. 실행 중이던 SQL은 `INSERT ... SELECT` 형태였다.
3. MariaDB가 데드락을 감지하고 해당 트랜잭션을 롤백했다.

다만 예외가 발생한 SQL이 데드락의 유일한 원인이라고 단정할 수는 없다.

데드락은 하나의 SQL만으로 발생하기보다, 여러 트랜잭션에서 실행된 SQL과 잠금 획득 순서가 결합되어 발생하기 때문이다.

## 3. `INSERT ... SELECT`에서 확인할 점

`INSERT ... SELECT`는 하나의 SQL에서 원본 데이터를 읽고 그 결과를 다른 테이블에 저장한다.

```text
원본 테이블 조회
+
대상 테이블 INSERT
```

따라서 문제를 분석할 때는 INSERT 대상 테이블뿐 아니라 SELECT 대상 테이블에 동시에 접근하는 다른 트랜잭션도 확인해야 한다.

특히 다음과 같은 작업이 동시에 실행되는지 살펴볼 필요가 있다.

```sql
UPDATE processing_target
SET ...
WHERE request_key = ?;
```

```sql
DELETE FROM processing_target
WHERE request_key = ?;
```

```sql
INSERT INTO result_log (...)
SELECT ...
FROM processing_target
WHERE request_key = ?;
```

여러 트랜잭션이 같은 테이블과 인덱스를 서로 다른 순서로 접근하면 잠금 순환이 만들어질 수 있다.

단, `INSERT ... SELECT`를 사용했다는 사실만으로 데드락이 반드시 발생하는 것은 아니다.

실제 발생 여부는 다음 조건에 영향을 받는다.

- 동시에 실행되는 트랜잭션 수
- 각 트랜잭션의 SQL 실행 순서
- 조회 및 수정 대상 데이터 범위
- 인덱스 구성
- 트랜잭션 격리 수준
- 트랜잭션이 유지되는 시간

## 4. 예상 가능한 데드락 시나리오

현재 애플리케이션 로그만으로 실제 데드락 순환 구조를 확정할 수는 없다.

다만 동일한 요청 또는 인접한 데이터를 여러 작업이 동시에 처리했다면 다음과 같은 시나리오를 의심할 수 있다.

```text
Transaction A
1. 원본 테이블 데이터 처리
2. 로그 테이블 데이터 적재
3. 원본 데이터 상태 변경 또는 삭제

Transaction B
1. 로그 테이블 데이터 처리
2. 원본 테이블 데이터 처리
3. 원본 데이터 상태 변경 또는 삭제
```

두 트랜잭션의 테이블 접근 순서가 다르면 다음과 같은 순환 대기가 발생할 수 있다.

```text
Transaction A
→ 원본 테이블의 Lock 보유
→ 로그 테이블의 Lock 대기

Transaction B
→ 로그 테이블의 Lock 보유
→ 원본 테이블의 Lock 대기
```

이 상태가 되면 MariaDB는 데드락을 감지하고 하나의 트랜잭션을 롤백한다.

따라서 예외가 발생한 SQL뿐 아니라 해당 트랜잭션에서 실행된 전체 SQL 순서와 동시에 실행된 다른 트랜잭션을 함께 확인해야 한다.

## 5. 인덱스와 잠금 범위 확인

조회 조건에 적절한 인덱스가 없다면 데이터베이스가 더 넓은 범위를 탐색할 수 있다.

```sql
WHERE request_key = ?
```

예를 들어 `request_key`가 주요 조회 조건인데 적절한 인덱스가 없다면 다수의 행을 확인하는 실행 계획이 선택될 수 있다.

이는 쿼리 처리 시간을 증가시키고, 다른 트랜잭션과 경합할 가능성을 높일 수 있다.

다음 명령어로 인덱스와 실행 계획을 확인할 수 있다.

```sql
SHOW INDEX FROM processing_target;
```

```sql
SHOW INDEX FROM result_log;
```

```sql
EXPLAIN
SELECT ...
FROM processing_target
WHERE request_key = ?;
```

확인해야 할 항목은 다음과 같다.

- 조회 조건에 사용되는 인덱스가 존재하는가
- 실행 계획에서 해당 인덱스를 실제로 사용하는가
- 불필요하게 넓은 범위를 조회하고 있지 않은가
- 복합 인덱스의 컬럼 순서가 조회 조건에 적합한가
- 로그 테이블의 기본키나 유니크 인덱스에서 경합이 발생할 가능성이 있는가

인덱스가 존재한다는 사실만으로 충분하지 않다. 실제 실행 계획에서 해당 인덱스를 사용하는지도 확인해야 한다.

## 6. Gap Lock이 원인일까?

트랜잭션 격리 수준이 `REPEATABLE READ`인 환경에서는 쿼리 형태와 인덱스 조건에 따라 Record Lock, Gap Lock 또는 Next-Key Lock이 사용될 수 있다.

Gap Lock은 존재하는 행 자체가 아니라 인덱스 레코드 사이의 범위에 적용되는 잠금이다.

이 때문에 서로 다른 데이터를 처리하는 것처럼 보여도, 쿼리가 동일하거나 인접한 인덱스 범위를 대상으로 한다면 잠금 경합이 발생할 가능성이 있다.

다만 애플리케이션 예외 로그만으로 다음과 같이 결론 내리면 안 된다.

```text
이번 데드락의 원인은 Gap Lock이다.
```

현재 로그에서 확실하게 확인되는 것은 MariaDB가 데드락을 감지했다는 사실뿐이다.

Gap Lock의 실제 개입 여부를 판단하려면 데드락 발생 당시의 DB 잠금 정보를 확인해야 한다.

```sql
SHOW ENGINE INNODB STATUS;
```

출력 결과의 `LATEST DETECTED DEADLOCK` 영역에서는 일반적으로 다음 정보를 확인할 수 있다.

- 데드락에 참여한 트랜잭션
- 각 트랜잭션이 실행하던 SQL
- 각 트랜잭션이 보유한 Lock
- 각 트랜잭션이 기다리던 Lock
- 롤백 대상으로 선택된 트랜잭션

정확한 원인 분석을 위해서는 애플리케이션 예외 스택과 InnoDB 데드락 정보를 함께 확인해야 한다.

## 7. `synchronized`만으로 해결할 수 없는 이유

배치 메서드에 `synchronized`를 적용하면 하나의 JVM 안에서는 동시에 한 스레드만 해당 메서드를 실행하도록 제한할 수 있다.

하지만 `synchronized`는 JVM 내부 잠금이다.

```text
인스턴스 A의 synchronized
≠
인스턴스 B의 synchronized
```

애플리케이션이 여러 인스턴스로 실행된다면 각 인스턴스는 서로 다른 JVM을 사용한다.

따라서 다음과 같은 상황이 가능하다.

```text
인스턴스 A
→ synchronized 메서드 실행

인스턴스 B
→ 인스턴스 A의 Lock을 인식하지 못함
→ 동일한 synchronized 메서드 실행
```

다중 인스턴스 환경에서 같은 배치의 중복 실행을 막으려면 JVM Lock이 아닌 분산 환경에서 공유되는 실행 제어 수단이 필요하다.

대표적인 방법은 다음과 같다.

- DB 기반 실행 Lock
- Redis 기반 분산 Lock
- 스케줄 분산 Lock 라이브러리
- 배치 실행 상태 테이블
- 스케줄러 전용 인스턴스 운영

단, 전체 배치에 하나의 분산 Lock을 적용하면 정상적인 병렬 처리까지 제한할 수 있다.

따라서 배치 전체를 단일 실행할 것인지, 요청 단위로 병렬 처리를 허용할 것인지에 따라 Lock 범위를 결정해야 한다.

## 8. 개선 방법 1: 장애 로그 보강

현재 예외 로그만으로는 어떤 데이터가 실패했는지, 자동 복구되었는지 빠르게 판단하기 어렵다.

운영 로그에는 최소한 다음 정보가 포함되어야 한다.

```text
처리 요청 식별값
현재 처리 단계
대상 데이터 건수
발생한 예외 유형
재시도 횟수
최종 성공 또는 실패 여부
```

예시는 다음과 같다.

```java
log.error(
    "결과 로그 적재 실패. requestKey={}, targetCount={}, retryCount={}",
    requestKey,
    targetCount,
    retryCount,
    exception
);
```

단, 공개 블로그나 외부 로그 공유 과정에서는 실제 고객 식별값, 전화번호, 이메일 등의 개인정보가 포함되지 않도록 주의해야 한다.

운영 로그에서도 원문 개인정보 대신 내부 추적용 식별값이나 마스킹된 값을 사용하는 것이 안전하다.

## 9. 개선 방법 2: 비동기 예외 처리 보강

Reactor를 사용하는 코드에서 `subscribe()` 이후 발생한 예외는 외부의 일반적인 `try-catch`로 잡히지 않을 수 있다.

다음 코드는 비동기 실행 중 발생한 오류를 완전히 처리하지 못할 수 있다.

```java
try {
    publisher.subscribe();
} catch (Exception e) {
    log.error("처리 실패", e);
}
```

`subscribe()`가 반환된 이후 다른 실행 흐름에서 예외가 발생하면 바깥쪽 `try-catch`의 범위를 벗어나기 때문이다.

따라서 Reactive 체인 내부에 예외 처리 로직을 구성해야 한다.

```java
publisher
    .doOnError(error ->
        log.error("배치 처리 중 오류 발생", error)
    )
    .subscribe(
        result -> log.info("배치 처리 완료"),
        error -> saveErrorLog(error)
    );
```

가능하다면 하위 서비스에서 직접 `subscribe()`하지 않고 `Mono` 또는 `Flux`를 반환하는 방식이 더 관리하기 쉽다.

```java
public Mono<Void> processResult() {
    return executeProcess()
        .doOnError(this::saveErrorLog);
}
```

이렇게 하면 상위 계층에서 완료, 실패, 재시도 정책을 하나의 Reactive 체인으로 관리할 수 있다.

## 10. 개선 방법 3: Deadlock 자동 재시도

데드락은 동시에 실행된 트랜잭션의 시점과 순서에 따라 일시적으로 발생할 수 있다.

MariaDB가 데드락 트랜잭션을 롤백한 후 새로운 트랜잭션으로 동일 작업을 재실행하면 정상 처리될 가능성이 있다.

Spring Retry를 사용하면 데드락 예외에 한해 제한적인 자동 재시도를 적용할 수 있다.

```java
@Retryable(
    retryFor = DeadlockLoserDataAccessException.class,
    maxAttempts = 3,
    backoff = @Backoff(
        delay = 200,
        multiplier = 2
    )
)
public void processResult() {
    transactionService.processResultInTransaction();
}
```

`Backoff`를 적용하면 모든 작업이 즉시 다시 실행되면서 같은 잠금 충돌을 반복하는 현상을 줄일 수 있다.

```text
첫 번째 실패
→ 200ms 대기

두 번째 실패
→ 400ms 대기

세 번째 시도
```

재시도 대상은 일시적으로 복구할 가능성이 있는 오류로 제한해야 한다.

재시도를 검토할 수 있는 예외는 다음과 같다.

- Deadlock
- Lock 획득 실패
- Lock wait timeout

반면 다음과 같은 오류는 재시도해도 해결되지 않을 가능성이 높다.

- SQL 문법 오류
- 필수값 누락
- 데이터 길이 초과
- 제약조건 위반
- 업무 검증 실패

재시도 횟수를 모두 소진한 경우에는 최종 실패를 별도로 기록하고 재처리할 수 있어야 한다.

::: info Spring 6 이상이라면
`DeadlockLoserDataAccessException`은 Spring 6.0.3부터 사용 중단(deprecated) 대상이다. 새 코드에서는 상위 예외인 `PessimisticLockingFailureException`을 재시도 대상으로 잡는 편이 안전하다.
:::

## 11. 개선 방법 4: Retry와 Transaction 분리

데드락이 발생하면 기존 트랜잭션은 롤백된다.

따라서 단순히 같은 메서드를 다시 호출하는 것이 아니라, 재시도마다 새로운 트랜잭션이 생성되도록 구성해야 한다.

이를 위해 재시도와 트랜잭션을 서로 다른 서비스로 분리할 수 있다.

```text
ResultRetryService
└─ 재시도 정책 담당

ResultTransactionService
└─ 트랜잭션 처리 담당
```

재시도 서비스는 다음과 같이 구성할 수 있다.

```java
@Service
@RequiredArgsConstructor
public class ResultRetryService {

    private final ResultTransactionService transactionService;

    @Retryable(
        retryFor = DeadlockLoserDataAccessException.class,
        maxAttempts = 3,
        backoff = @Backoff(delay = 200, multiplier = 2)
    )
    public void process(String requestKey) {
        transactionService.processInTransaction(requestKey);
    }
}
```

트랜잭션 처리는 별도의 Bean에서 수행한다.

```java
@Service
@RequiredArgsConstructor
public class ResultTransactionService {

    private final ResultMapper resultMapper;

    @Transactional
    public void processInTransaction(String requestKey) {
        resultMapper.insertResultLog(requestKey);
        resultMapper.updateResult(requestKey);
        resultMapper.deleteProcessedData(requestKey);
    }
}
```

처리 흐름은 다음과 같다.

```text
첫 번째 트랜잭션 시작
→ Deadlock 발생
→ 트랜잭션 전체 롤백
→ Backoff 대기
→ 새로운 트랜잭션 시작
→ 작업 전체 재실행
```

같은 클래스 내부에서 자기 자신의 메서드를 호출하면 Spring AOP 프록시를 거치지 않을 수 있다.

```java
this.processInTransaction();
```

이 경우 `@Transactional`이나 `@Retryable`이 의도대로 적용되지 않을 수 있으므로 별도 Bean으로 분리하는 것이 명확하다.

## 12. 재시도 전에 확인해야 할 멱등성

데드락 재시도를 적용할 때는 처리 로직이 멱등성을 보장하는지 확인해야 한다.

멱등성이란 동일한 작업을 여러 번 실행해도 최종 결과가 달라지지 않는 성질이다.

예를 들어 다음 작업은 재시도 시 중복 처리 위험이 있다.

- 외부 메시지 중복 발송
- 로그 데이터 중복 저장
- 동일 금액의 중복 차감
- 상태 변경 이벤트 중복 발행

데드락이 발생하면 DB 트랜잭션은 롤백되지만, 트랜잭션 안에서 호출한 외부 시스템의 작업까지 자동으로 롤백되는 것은 아니다.

따라서 재시도 대상 트랜잭션 안에는 가능하면 DB 작업만 포함하고, 외부 API 호출이나 메시지 발행은 분리해야 한다.

필요하다면 다음과 같은 방법을 사용할 수 있다.

- 요청 식별값 기반 중복 처리 방지
- 유니크 키 설정
- 처리 상태 확인 후 실행
- Transactional Outbox 패턴
- 외부 API의 멱등성 키 활용

자동 재시도는 멱등성이 확보된 상태에서 적용해야 한다.

## 13. 개선 방법 5: 트랜잭션 범위 축소

트랜잭션이 오래 유지될수록 Lock 보유 시간도 길어진다.

트랜잭션 내부에 다음 작업이 포함되어 있다면 분리를 검토할 수 있다.

- 외부 API 호출
- 복잡한 데이터 변환
- 대량 반복 처리
- 파일 입출력
- 불필요한 조회
- 긴 대기 작업

다음과 같은 구조보다

```text
트랜잭션 시작
→ 외부 API 호출
→ 데이터 가공
→ 원본 데이터 조회
→ 로그 데이터 INSERT
→ 원본 데이터 UPDATE
→ 트랜잭션 종료
```

DB 정합성이 필요한 작업만 트랜잭션에 포함하는 것이 좋다.

```text
외부 API 호출
→ 데이터 가공

트랜잭션 시작
→ 로그 데이터 INSERT
→ 원본 데이터 UPDATE
→ 트랜잭션 종료
```

트랜잭션 범위를 줄이면 Lock이 유지되는 시간이 줄어들어 다른 작업과 경합할 가능성도 낮아진다.

## 14. 개선 방법 6: 테이블 접근 순서 통일

여러 처리 경로가 같은 테이블을 사용한다면 가능한 한 동일한 순서로 접근해야 한다.

예를 들어 모든 트랜잭션이 다음 순서로 실행되도록 통일한다.

```text
1. 원본 테이블 처리
2. 결과 로그 테이블 처리
3. 후속 상태 테이블 처리
```

일부 로직은 원본 테이블부터 접근하고 다른 로직은 로그 테이블부터 접근하면 서로 반대 방향으로 Lock을 획득할 수 있다.

```text
로직 A
원본 테이블 → 로그 테이블

로직 B
로그 테이블 → 원본 테이블
```

이러한 접근 순서 차이는 대표적인 데드락 발생 조건 중 하나다.

따라서 데드락이 발생한 메서드만 확인할 것이 아니라 동일한 테이블을 사용하는 다른 배치와 API의 SQL 실행 순서도 함께 확인해야 한다.

## 15. 트랜잭션 격리 수준 변경 검토

현재 환경의 격리 수준이 `REPEATABLE READ`이고 업무 특성상 허용할 수 있다면, 문제가 발생한 트랜잭션에 한해 `READ COMMITTED` 적용을 검토할 수 있다.

```java
@Transactional(isolation = Isolation.READ_COMMITTED)
public void processInTransaction(String requestKey) {
    // DB 처리
}
```

격리 수준을 낮추면 일부 잠금 경합이 줄어들 가능성이 있지만, 데이터 조회 결과의 일관성에도 영향을 줄 수 있다.

따라서 적용 전 다음 사항을 확인해야 한다.

- 동일한 트랜잭션에서 같은 데이터를 반복 조회하는가
- 반복 조회 결과가 달라져도 업무상 문제가 없는가
- 조회 후 수정하는 로직의 정합성이 유지되는가
- 다른 배치나 API와 동시에 실행될 때 문제가 없는가

격리 수준 변경은 데드락을 무조건 해결하는 설정이 아니다.

전체 DB의 기본 설정을 바로 변경하기보다 문제가 발생한 트랜잭션을 대상으로 충분한 테스트를 거쳐 적용하는 것이 안전하다.

## 16. 개선 우선순위

이번 문제는 다음 순서로 대응할 수 있다.

### 1단계: 정확한 원인 수집

- InnoDB 데드락 정보 확인
- 예외 발생 트랜잭션의 전체 SQL 순서 확인
- 동시에 실행된 다른 트랜잭션 확인
- 인덱스와 실행 계획 점검

### 2단계: 장애 추적 강화

- 요청 식별값 로그 추가
- 처리 단계별 로그 추가
- 재시도 횟수 기록
- 최종 성공 및 실패 여부 기록

### 3단계: 일시적 오류 자동 복구

- 데드락 예외 자동 재시도
- 재시도 간 Backoff 적용
- Retry와 Transaction 분리
- 재시도 전 멱등성 검증

### 4단계: 근본적인 Lock 구조 개선

- 트랜잭션 범위 축소
- 테이블 접근 순서 통일
- 중복 배치 실행 제어
- 인덱스 개선
- 격리 수준 검토

자동 재시도는 장애를 복구하는 방법이지, 데드락 발생 원인을 제거하는 방법은 아니다.

따라서 자동 복구와 근본 원인 개선을 함께 진행해야 한다.

## 마무리

이번 장애는 `INSERT ... SELECT` 형태의 결과 로그 적재 SQL이 실행되던 중 MariaDB가 데드락을 감지하면서 발생했다.

현재 로그를 통해 확정할 수 있는 내용은 다음과 같다.

```text
결과 로그 적재 단계에서 예외 발생
→ MariaDB Deadlock 감지
→ 현재 트랜잭션 롤백
→ 일부 결과 처리 실패
```

반면 다음 내용은 현재 애플리케이션 로그만으로 확정할 수 없다.

- 특정 인덱스가 직접적인 원인인지
- Gap Lock이 실제 데드락에 참여했는지
- 어떤 트랜잭션과 잠금 순환이 발생했는지
- 배치 중복 실행이 직접적인 원인인지

이를 확인하려면 InnoDB의 데드락 정보, 실행 계획, 인덱스 구성 및 전체 SQL 실행 순서를 추가로 분석해야 한다.

재발 방지를 위해서는 다음 두 가지 방향이 모두 필요하다.

```text
데드락 발생 시 안전하게 자동 복구
+
데드락을 유발하는 트랜잭션과 Lock 구조 개선
```

예외를 단순히 기록하는 데 그치지 않고, 실패한 작업을 추적하고 안전하게 재시도할 수 있는 구조를 만드는 것이 안정적인 배치 운영의 핵심이다.
