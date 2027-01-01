---
title: "LEFT JOIN을 했는데 행이 사라지거나 늘어난다"
description: "왼쪽은 모두 나와야 하는데 빠지고, 하나여야 하는데 두 번 나온다. 조건을 ON에 쓸 때와 WHERE에 쓸 때의 차이를 결과로 비교했다."
category: database
date: 2025-07-01
updated: 2027-01-01
period: half
---

캠페인을 모두 보여 주고, 매일 도는 일정이 있으면 옆에 함께 보여 주려고 한다. 일정이 없는 캠페인도 나와야 하므로 `LEFT JOIN`을 썼다.

연습용 데이터는 이렇다.

| 캠페인 | 일정 |
|---|---|
| 1 봄 | 일정 1, 일정 2 |
| 2 여름 | 일정 3 (삭제됨) |
| 3 가을 | 없음 |

## 사라지는 행

```sql
SELECT c.id, c.name, s.id AS schedule_id
FROM campaign c
LEFT JOIN schedule s ON s.campaign_id = c.id
WHERE s.type = 'DAILY'
  AND s.deleted = 0;
```

| id | name | schedule_id |
|---|---|---|
| 1 | 봄 | 1 |
| 1 | 봄 | 2 |

여름과 가을이 없어졌다. `LEFT JOIN`은 가을 옆에 빈 일정을 붙여 준다. 그다음 `WHERE`가 `s.type = 'DAILY'`를 확인하는데, 빈 값은 이 조건을 통과하지 못한다. 결국 `INNER JOIN`과 같아진다.

조건을 `ON`으로 옮긴다.

```sql
SELECT c.id, c.name, s.id AS schedule_id
FROM campaign c
LEFT JOIN schedule s
  ON s.campaign_id = c.id
 AND s.type = 'DAILY'
 AND s.deleted = 0;
```

| id | name | schedule_id |
|---|---|---|
| 1 | 봄 | 1 |
| 1 | 봄 | 2 |
| 2 | 여름 | NULL |
| 3 | 가을 | NULL |

- `ON`은 **무엇을 붙일지** 정한다. 붙일 것이 없어도 왼쪽은 남는다.
- `WHERE`는 **무엇을 남길지** 정한다. 왼쪽도 지워진다.

오른쪽 테이블의 조건이 `WHERE`에 있으면 다시 본다. `IS NULL`은 예외다. 붙은 것이 없는 행을 찾을 때 일부러 쓴다.

## 늘어나는 행

아직 봄이 두 번 나온다. 일정이 두 개이기 때문이다. 조인은 짝이 맞는 만큼 행을 만든다.

이때 `DISTINCT`를 붙이고 싶어진다. 일정 번호가 서로 다르니 줄지 않고, 일정 번호를 빼면 줄어들지만 왜 늘었는지는 그대로 남는다. 먼저 질문을 정해야 한다. 두 개 가운데 어느 것을 보여 줄 것인가?

가장 최근 것이라면 캠페인마다 하나로 줄인 다음 붙인다.

```sql
SELECT c.id, c.name, s.id AS schedule_id
FROM campaign c
LEFT JOIN (
    SELECT campaign_id, MAX(id) AS id
    FROM schedule
    WHERE type = 'DAILY' AND deleted = 0
    GROUP BY campaign_id
) latest ON latest.campaign_id = c.id
LEFT JOIN schedule s ON s.id = latest.id;
```

| id | name | schedule_id |
|---|---|---|
| 1 | 봄 | 2 |
| 2 | 여름 | NULL |
| 3 | 가을 | NULL |

이제 캠페인 하나에 한 줄이다. 오른쪽이 하나임을 보장하고 붙이면 아무리 많이 이어도 행이 늘지 않는다.

## 합계는 더 조용히 틀린다

목록에서는 두 번 나오는 것이 눈에 보인다. 합계는 그렇지 않다. 주문에 결제 내역과 배송 내역을 함께 붙이면 결제 2건과 배송 3건이 6줄이 되고, 결제 금액은 세 배로 더해진다. 둘 이상을 붙여 합계를 낼 때는 각각 먼저 더한 다음 붙인다.

개수를 셀 때도 조심한다.

```sql
SELECT c.id,
       COUNT(*)    AS wrong,
       COUNT(s.id) AS schedules
FROM campaign c
LEFT JOIN schedule s ON s.campaign_id = c.id AND s.deleted = 0
GROUP BY c.id;
```

일정이 없는 가을도 `COUNT(*)`로는 1이 나온다. 빈 일정이 붙은 한 줄을 세기 때문이다. `COUNT(s.id)`는 비어 있지 않은 것만 세므로 0이 나온다.

## 확인하는 습관

- 조인을 더할 때마다 행의 수를 센다. 왼쪽 테이블의 수와 같아야 하는지 먼저 말해 본다.
- 시험 데이터에 짝이 없는 것, 하나인 것, 둘인 것을 모두 넣는다.
- 하나뿐이어야 하는 관계라면 `UNIQUE` 제약으로 약속을 남긴다. 그러면 쿼리마다 걱정하지 않아도 된다.
