---
title: "NOT IN에 null이 섞이면 결과가 사라진다"
description: "빌린 적 없는 회원을 찾았더니 한 명도 나오지 않는다. null 하나가 결과를 모두 지우는 이유와 안전한 쿼리."
category: database
date: 2021-01-01
updated: 2027-01-01
period: half
---

책을 한 번도 빌리지 않은 회원을 찾는다.

```sql
SELECT *
FROM member
WHERE id NOT IN (SELECT member_id FROM rental);
```

회원이 세 명이고 빌린 사람은 1번뿐이니 2번과 3번이 나와야 한다. 그런데 0건이 나온다. 오류도 없다. `rental`에 `member_id`가 null인 행이 하나 있으면 이렇게 된다.

## null과 비교하면 모른다는 답이 나온다

`NOT IN`은 목록의 값 하나하나와 다른지 묻는 조건이다. 목록이 `(1, NULL)`이면 이렇게 풀린다.

```sql
id <> 1 AND id <> NULL
```

`id <> NULL`은 참도 거짓도 아닌 "알 수 없음"이다. `AND`로 묶인 조건 중 하나가 알 수 없으면 전체가 참이 될 수 없다. `WHERE`는 참인 행만 남기므로 아무 회원도 통과하지 못한다.

`IN`은 이런 문제가 눈에 띄지 않는다. 하나만 맞으면 참이 되기 때문이다. 그래서 `IN`으로 잘 되던 쿼리에 `NOT`만 붙였을 때 사고가 난다.

## NOT EXISTS로 쓴다

```sql
SELECT m.*
FROM member m
WHERE NOT EXISTS (
    SELECT 1 FROM rental r WHERE r.member_id = m.id
);
```

"이 회원의 대여 기록이 있는가"를 묻는다. null인 기록은 어느 회원과도 연결되지 않으므로 결과에 영향을 주지 않는다. 읽을 때도 의도가 바로 보인다.

`LEFT JOIN`으로도 같은 결과를 얻는다.

```sql
SELECT m.*
FROM member m
LEFT JOIN rental r ON r.member_id = m.id
WHERE r.id IS NULL;
```

여기서 확인하는 컬럼은 null이 될 수 없는 기본 키여야 한다. 값이 비어 있을 수 있는 컬럼으로 확인하면 기록이 있는 회원까지 나온다.

`NOT IN`을 그대로 쓰고 싶다면 null을 빼고 넘긴다.

```sql
SELECT *
FROM member
WHERE id NOT IN (
    SELECT member_id FROM rental WHERE member_id IS NOT NULL
);
```

## Java에서 목록을 넘길 때

MyBatis나 JPA로 목록을 넘길 때도 마찬가지다. 목록 안에 null이 들어 있으면 결과가 비어 버린다. 목록이 비어 있을 때도 생각해야 한다. `NOT IN ()`은 문법 오류가 나는 경우가 많다. 제외할 것이 없다면 조건을 빼고 모두 조회한다.

## 컬럼에서 막기

대여 기록에 회원이 없어도 되는지부터 묻는다. 꼭 있어야 한다면 컬럼을 `NOT NULL`로 만든다. 지금 null이 없다는 것과 앞으로도 들어올 수 없다는 것은 다르다. 이 쿼리는 null이 처음 들어온 날 조용히 틀리기 시작한다.

테스트 데이터에도 null을 한 줄 넣어 둔다. 0건이 정말 없어서 나온 것인지 구별할 수 있다.
