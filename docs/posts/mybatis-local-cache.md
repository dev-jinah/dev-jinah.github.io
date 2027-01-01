---
title: "MyBatis에서 update 했는데 select 결과가 안 바뀌는 이유"
description: "SqlSession 로컬 캐시 때문에 이전 값이 조회된 문제와 flushCache를 고른 이유."
category: java-spring
date: 2026-03-13
koOnly: true
origin: ["https://velog.io/@jahappy/MyBatis%EC%97%90%EC%84%9C-update-%ED%96%88%EB%8A%94%EB%8D%B0-select-%EA%B2%B0%EA%B3%BC%EA%B0%80-%EC%95%88-%EB%B0%94%EB%80%8C%EB%8A%94-%EC%9D%B4%EC%9C%A0-Local-Cache-%EC%9D%B4%EC%8A%88-%ED%95%B4%EA%B2%B0"]
---

MyBatis로 개발을 하다 보면 **DB 값은 정상적으로 update 되었는데 select 결과가 바뀌지 않는 상황**을 경험할 수 있다.

최근 실제 서비스 로직에서 아래와 같은 문제를 겪었다.

- DB에서는 **update가 정상적으로 수행됨**
- 하지만 Java 코드에서 다시 `select`를 수행하면 **이전 값이 그대로 조회됨**

처음에는 다음과 같은 문제들을 의심했다.

- 트랜잭션 문제
- commit 문제
- 쿼리 문제
- DB replication 문제

하지만 원인은 MyBatis Local Cache(1차 캐시)였다.

이번 글에서는 실제 겪었던 상황을 기준으로  
**왜 이런 문제가 발생하는지와 해결 방법**을 정리해본다.

## 문제 상황

코드는 대략 아래와 같은 구조였다.

```java
for (...) {
    mapper.selectData(param);
}

// 다른 로직에서 update 수행
mapper.updateData(param);

for (...) {
    mapper.selectData(param);
}
```

이때 발생한 현상은 다음과 같다.

1. 첫 번째 `select` 수행
2. 다른 로직에서 `update` 수행
3. 두 번째 `select` 수행

여기서 `update`는 같은 `SqlSession`이 아닌 곳에서 실행됐다. 같은 세션에서 실행한 `insert`, `update`, `delete`는 로컬 캐시를 자동으로 비우므로 이 문제가 생기지 않는다. `REQUIRES_NEW`로 열린 다른 트랜잭션이나 다른 스레드, 다른 서버에서 값을 바꿨을 때 나타난다.

하지만 **두 번째 select에서도 이전 값이 조회되는 문제**가 발생했다.

DB에서 직접 조회하면 **update된 값이 정상적으로 존재**했다.

## 원인: MyBatis Local Cache (1차 캐시)

MyBatis에는 Local Cache(로컬 캐시)라는 기능이 존재한다.

이 캐시는 **SqlSession 단위로 동작하는 1차 캐시**이며  
같은 세션에서 동일한 쿼리를 실행하면 **DB를 다시 조회하지 않고 캐시 결과를 반환**한다.

즉 다음과 같은 흐름이 발생할 수 있다.

```text
1. select 실행
   → DB 조회
   → 결과를 SqlSession 캐시에 저장

2. 다른 로직에서 update 실행

3. 같은 SqlSession에서 동일 select 실행
   → DB 조회하지 않음
   → 캐시에 저장된 이전 결과 반환
```

그래서 **DB 값은 변경되었지만 애플리케이션에서는 이전 값처럼 보이는 현상**이 발생한다.

## 왜 이런 캐시가 존재할까?

MyBatis 로컬 캐시는 **성능 최적화**를 위해 존재한다.

예를 들어 다음과 같은 코드가 있다고 가정하자.

```java
mapper.selectUser(1);
mapper.selectUser(1);
mapper.selectUser(1);
```

캐시가 없다면 DB를 **3번 조회**해야 하지만  
로컬 캐시가 있으면 **1번만 조회하고 이후에는 캐시를 사용**한다.

그래서 MyBatis는 기본적으로 **SqlSession 단위 캐시를 활성화**해두고 있다.

## 해결 방법

이 문제를 해결하는 방법은 여러 가지가 있다.

### 1. `SqlSession.clearCache()` 사용

현재 세션의 로컬 캐시를 직접 초기화하는 방법이다.

```java
sqlSession.clearCache();
```

이후 실행되는 `select`는 DB를 다시 조회하게 된다.

### 2. `localCacheScope=STATEMENT` 설정

MyBatis 설정을 변경해 **statement 단위 캐시**만 사용하도록 할 수 있다.

```xml
<settings>
    <setting name="localCacheScope" value="STATEMENT"/>
</settings>
```

이렇게 설정하면 **쿼리 실행마다 캐시가 초기화**된다.

### 3. 특정 쿼리에만 `flushCache="true"` 적용 (이번 케이스)

하지만 위 방법들은 **전체 캐시 동작에 영향을 주기 때문에**  
성능에 영향을 줄 수 있다.

우리 서비스에서는 동일 쿼리가 반복되는 로직이 많아  
로컬 캐시를 완전히 비활성화하는 것은 적절하지 않았다.

그래서 **문제가 발생한 조회 쿼리에만 캐시를 비우도록 처리**했다.

```xml
<select id="selectExample"
        parameterType="map"
        resultType="Example"
        flushCache="true">

    SELECT *
    FROM example_table
    WHERE id = #{id}

</select>
```

이 옵션을 적용하면 해당 `select` 실행 시

- SqlSession 로컬 캐시
- namespace 2차 캐시 (사용 시)

가 **flush**되면서 DB를 다시 조회하게 된다.

## 왜 이 방법을 선택했는가

이번 문제는

- 특정 로직에서
- `for`문으로 반복 조회하는 과정 중
- 다른 로직에서 `update`가 발생했고
- 동일한 `SqlSession`에서 조회가 계속 진행되면서

**이전 캐시 결과가 계속 반환되는 문제**였다.

따라서 캐시 정책을 전체적으로 변경하기보다는

> 문제가 발생한 조회 쿼리에만 `flushCache="true"`를 적용해  
> 해당 시점에만 캐시를 초기화하도록 처리했다.

이 방법으로 **캐시 전략은 유지하면서 문제만 해결**할 수 있었다.

## 정리

MyBatis에서 **update 이후 select 결과가 반영되지 않는다면**  
다음 사항을 먼저 확인해보는 것이 좋다.

- 동일 `SqlSession`에서 반복 조회가 이루어지고 있는지
- 다른 로직에서 update가 발생했는지
- MyBatis **Local Cache 영향**인지

그리고 전체 캐시 정책을 변경하기 어렵다면

> 문제가 발생한 쿼리에만 `flushCache="true"`를 적용하는 방법도 좋은 해결책이 될 수 있다.
