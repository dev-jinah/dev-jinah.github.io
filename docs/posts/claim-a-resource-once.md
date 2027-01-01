---
title: "여러 서버가 같은 사물함을 고르지 않게 하려면"
description: "비어 있는 자원을 하나씩 나눠 줄 때 생기는 경쟁 상태를 조건부 UPDATE로 푼다. 개수 컬럼이 실제와 어긋나는 문제도 함께 다룬다."
category: database
date: 2023-01-01
updated: 2027-01-01
period: half
---

회원이 가입하면 비어 있는 사물함을 하나 배정한다고 하자. 코드는 간단하다. 비어 있는 것을 찾고, 배정하고, 저장한다. 서버가 여러 대가 되면 이 순서가 깨진다.

```text
서버 A: 7번이 비어 있네 → 7번 배정
서버 B: 7번이 비어 있네 → 7번 배정
```

둘 다 맞는 일을 했는데 결과는 틀렸다.

## 확인과 변경을 한 문장으로

읽을 때 본 값을 조건에 넣고 바꾼다.

```sql
UPDATE locker
   SET used_count = used_count + 1
 WHERE id = ?
   AND used_count = ?
```

바뀐 행이 1이면 내가 차지한 것이고, 0이면 그사이 다른 서버가 먼저 가져간 것이다. 0이면 다음 후보로 넘어간다. 후보를 한 번에 열 개쯤 읽어 두면 다시 조회하는 횟수가 줄어든다.

모든 서버가 맨 앞의 후보부터 시작하면 계속 부딪힌다. 시작 위치를 무작위로 정하면 충돌이 크게 줄어든다.

## 잠긴 것은 건너뛰기

MySQL 8과 MariaDB 10.6부터는 다른 트랜잭션이 잡고 있는 행을 건너뛸 수 있다.

```sql
SELECT id
  FROM locker
 WHERE owner_id IS NULL
 ORDER BY id
 LIMIT 1
   FOR UPDATE SKIP LOCKED
```

서버마다 서로 다른 행을 받는다. 같은 트랜잭션 안에서 배정까지 끝내야 한다.

어느 방법을 쓰든 사물함 하나에 한 명만 허용한다면 유일 인덱스를 꼭 건다. 코드가 틀려도 DB가 막아 준다.

## 트랜잭션을 짧게

배정이 끝난 뒤 외부 API를 부르고 메일을 보내는 일까지 한 트랜잭션에 넣으면 그동안 잠금이 풀리지 않는다. 배정을 먼저 커밋하고 나머지는 그 뒤에 한다. 대신 뒤의 일이 실패했을 때 배정을 되돌릴지 다시 시도할지 정해 둬야 한다.

Spring에서는 `REQUIRES_NEW`나 `TransactionTemplate`으로 배정만 따로 묶을 수 있다. `REQUIRES_NEW`는 커넥션을 하나 더 쓴다. 요청이 몰리면 커넥션 풀이 바닥날 수 있다.

## 세어 둔 숫자는 언젠가 틀린다

빠르게 고르려고 `used_count`처럼 미리 세어 둔 컬럼을 쓰기도 한다. 배정할 때 1을 더하고, 해제할 때 1을 빼고, 옮길 때는 둘 다 바꾼다. 한 군데만 빠뜨려도 실제와 어긋난다. 누군가 DB에서 직접 고쳐도 마찬가지다.

그래서 처음부터 맞춰 보는 쿼리를 함께 만든다.

```sql
SELECT l.id, l.used_count, COUNT(m.id) AS actual
  FROM locker l
  LEFT JOIN member m ON m.locker_id = l.id AND m.deleted_at IS NULL
 GROUP BY l.id, l.used_count
HAVING l.used_count <> COUNT(m.id)
```

하루 한 번 돌려서 결과가 나오면 알린다. 자동으로 고치기만 하면 어디서 틀리는지 영영 모른다. 값을 줄일 때는 `used_count > 0` 조건을 넣고, 바뀐 행이 없으면 로그를 남긴다. 음수가 되려던 순간이 원인을 찾을 좋은 단서다.

데이터가 적다면 세어 두지 말고 그때그때 `COUNT`하는 편이 가장 안전하다.
