---
title: "목록 화면이 점점 느려질 때: 필요한 컬럼만 읽기"
description: "행은 수백 개인데 응답은 느리다. 본문까지 함께 읽는 조회, 존재 확인에 쓰는 전체 조회, 한 건씩 도는 수정을 고쳐 본다."
category: database
date: 2023-07-01
updated: 2027-01-01
period: half
---

처음에는 빠르던 화면이 데이터가 쌓이면서 느려진다. 인덱스도 있고 행도 많지 않다. 이럴 때는 몇 행을 읽는지보다 **한 행이 얼마나 큰지** 봐야 한다.

## 목록에 본문까지 읽고 있다

JPA로 엔티티를 조회하면 모든 컬럼을 가져온다. 문서 본문이나 긴 JSON이 들어 있는 테이블이라면 목록 한 번에 수십 MB를 읽기도 한다. 화면에는 제목과 날짜만 보이는데도 그렇다.

```java
public record DocumentRow(Long id, String title, Instant expiresAt) {}

List<DocumentRow> rows = queryFactory
        .select(Projections.constructor(DocumentRow.class,
                document.id, document.title, document.expiresAt))
        .from(document)
        .where(document.ownerId.eq(ownerId))
        .orderBy(document.id.desc())
        .limit(20)
        .fetch();
```

이렇게 필요한 것만 고르면 DB가 읽는 양, 네트워크로 보내는 양, 힙에 쌓이는 양이 모두 줄어든다. 영속성 컨텍스트가 관리할 객체도 없다.

본문이 거의 항상 따로 쓰인다면 테이블을 나누는 것도 방법이다.

## 있는지만 알면 되는데 전부 읽는다

"이 사용자가 문서를 가지고 있는가"를 확인하려고 목록을 모두 읽고 `isEmpty()`를 부르는 코드가 있다. 개수를 세는 것도 한 건만 찾으면 되는 일에는 과하다.

```java
boolean used = queryFactory
        .selectOne()
        .from(document)
        .where(document.ownerId.eq(ownerId))
        .fetchFirst() != null;
```

한 건을 찾는 순간 멈춘다.

## 중복을 확인하려고 비교 대상을 모두 가져온다

새 값이 이미 있는지 보려고 같은 그룹의 데이터를 전부 읽어 Java에서 비교하면, 그룹이 커질수록 느려진다. 비교할 값을 컬럼으로 만들고 유일 인덱스를 거는 편이 빠르고 정확하다. 두 요청이 동시에 와도 DB가 막아 준다.

## 한 건씩 고친다

같은 값으로 바꾸는 일이라면 한 번에 끝낸다.

```java
@Modifying(flushAutomatically = true, clearAutomatically = true)
@Query("update Product p set p.badgeId = :badgeId where p.id in :ids")
int changeBadge(@Param("badgeId") Long badgeId, @Param("ids") List<Long> ids);
```

이 쿼리는 영속성 컨텍스트를 거치지 않는다. `clearAutomatically`가 없으면 같은 트랜잭션에서 다시 조회해도 예전 값이 나올 수 있다. `@PreUpdate`도 실행되지 않으니 수정 시각은 쿼리에 직접 넣는다.

`IN`에 넣는 개수가 들쑥날쑥하다면 [쿼리 플랜 캐시](./hibernate-query-plan-cache)도 함께 확인한다.

## 고치기 전에 재기

1. 실제로 나가는 SQL을 로그로 본다.
2. 쿼리 시간과 응답을 만드는 시간을 나눠서 잰다.
3. `EXPLAIN`으로 읽는 행 수를 본다.
4. 한 가지만 고치고 다시 잰다.

쿼리는 10ms인데 화면이 2초 걸린다면 인덱스를 더해도 소용없다. 큰 데이터를 객체와 JSON으로 바꾸는 데 시간을 쓰고 있을 가능성이 크다.
