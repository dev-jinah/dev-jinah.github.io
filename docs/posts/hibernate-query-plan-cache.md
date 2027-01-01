---
title: "힙이 조금씩 차오른다면: Hibernate 쿼리 플랜 캐시와 IN 절"
description: "메모리 누수처럼 보이지만 캐시가 커진 것일 수 있다. IN 절의 개수가 달라질 때마다 새 플랜이 쌓이는 이유와 줄이는 방법."
category: java-spring
date: 2023-01-01
updated: 2027-01-01
period: half
---

서버를 다시 시작하면 괜찮다가 며칠 지나면 힙이 가득 찬다. 객체를 어딘가에 계속 담는 코드를 찾아봐도 없다. 이럴 때 확인할 곳이 Hibernate의 쿼리 플랜 캐시다.

## 쿼리마다 해석한 결과를 저장한다

Hibernate는 JPQL을 SQL로 바꾼 결과를 기억해 둔다. 같은 쿼리가 오면 다시 해석하지 않으려는 것이다. 문제는 `IN` 절이다. 값의 개수가 다르면 다른 쿼리로 본다.

```sql
select o from Order o where o.id in (?1)
select o from Order o where o.id in (?1, ?2)
select o from Order o where o.id in (?1, ?2, ?3)
```

한 번에 1개부터 1,000개까지 넘어오는 화면이 있다면 플랜도 1,000개까지 생길 수 있다. 개수가 많은 플랜일수록 크기도 크다. 캐시는 기본으로 2,048개까지 담기 때문에 힙이 작으면 상한에 닿기 전에 메모리가 먼저 떨어진다.

## 힙 덤프에서 확인하기

Eclipse MAT으로 덤프를 열고 Dominator Tree를 본다. `QueryPlanCache`나 `QueryInterpretationCache` 같은 이름이 위쪽에 있고 그 안에 비슷한 쿼리가 줄지어 있다면 이 경우다. 클래스 이름은 Hibernate 버전에 따라 다르다.

## 줄이는 방법

```yaml
spring:
  jpa:
    properties:
      hibernate:
        query:
          in_clause_parameter_padding: true
          plan_cache_max_size: 512
```

`in_clause_parameter_padding`을 켜면 개수를 2의 거듭제곱으로 맞춘다. 값이 5개, 6개, 7개일 때 모두 8개짜리 쿼리를 쓰고 남는 자리는 마지막 값으로 채운다. 1,000가지가 될 쿼리가 11가지로 줄어든다.

`plan_cache_max_size`는 캐시에 담을 개수를 줄인다. 너무 작으면 해석을 반복해 CPU를 쓰므로 앞의 설정을 먼저 적용하고 필요할 때만 조정한다.

## 쿼리 문자열도 확인한다

값을 바인딩하지 않고 문자열로 이어 붙이면 값마다 새 쿼리가 된다. 캐시가 가득 차는 것은 물론이고 SQL Injection에도 취약하다.

Hibernate 5에서 Criteria API를 쓴다면 숫자가 바인딩되지 않고 SQL에 그대로 들어갈 수 있다. `hibernate.criteria.literal_handling_mode: bind`로 바꿀 수 있다.

## 고친 뒤에 볼 것

재시작하면 힙은 당연히 낮아진다. 그것만으로 해결됐다고 판단하면 안 된다. 예전에 문제가 나타나던 기간만큼 지켜보고, Full GC 직후의 사용량이 계속 오르는지 확인한다. 직후 사용량이 일정하다면 정상이다.
