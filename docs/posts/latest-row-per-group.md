---
title: "그룹마다 가장 최근 기록 하나만 뽑기"
description: "장치마다 마지막 상태를 보여 주는 화면을 만들 때 쓰는 쿼리. GROUP BY로 잘 안 되는 이유와 시간이 같은 행이 있을 때의 차이."
category: database
date: 2018-01-01
updated: 2027-01-01
period: half
---

장치의 상태가 바뀔 때마다 기록이 쌓이는 테이블이 있다. 화면에는 장치마다 마지막 상태 하나만 보여 줘야 한다. 자주 만나는 문제인데 처음에는 생각보다 잘 풀리지 않는다.

## GROUP BY만으로는 부족하다

```sql
SELECT device_id, MAX(logged_at), status
FROM device_log
GROUP BY device_id;
```

SQL Server는 `status`가 `GROUP BY`에 없다며 오류를 낸다. MariaDB는 설정에 따라 실행되기도 하는데, 그때 나오는 `status`는 마지막 기록의 값이라는 보장이 없다. 오류가 나는 쪽이 차라리 낫다.

## 최근 시간을 구해서 다시 연결하기

```sql
SELECT d.device_id, d.status, d.logged_at
FROM device_log d
JOIN (
    SELECT device_id, MAX(logged_at) AS logged_at
    FROM device_log
    GROUP BY device_id
) latest ON latest.device_id = d.device_id
        AND latest.logged_at = d.logged_at;
```

장치마다 가장 늦은 시간을 구하고 원래 테이블에서 그 행을 찾는다. 대부분 잘 된다. 다만 같은 장치에 시간이 똑같은 기록이 두 개 있으면 두 줄이 모두 나온다. 장치가 두 번 보이는 화면은 이렇게 생긴다.

## 번호를 매겨서 첫 번째만 고르기

```sql
SELECT device_id, status, logged_at
FROM (
    SELECT device_id, status, logged_at,
           ROW_NUMBER() OVER (
               PARTITION BY device_id
               ORDER BY logged_at DESC, id DESC
           ) AS rn
    FROM device_log
) ranked
WHERE rn = 1;
```

`PARTITION BY`는 장치끼리 묶고, `ORDER BY`는 그 안에서 최근 순으로 세운다. 번호가 1인 행이 마지막 기록이다.

정렬에 `id DESC`를 함께 넣은 것이 중요하다. 시간이 같아도 순서가 하나로 정해져서 언제 실행해도 같은 결과가 나온다. 이것을 빼면 실행할 때마다 다른 행이 나올 수 있다.

`WHERE rn = 1`을 바깥에서 쓰는 이유는 번호가 `WHERE`보다 나중에 매겨지기 때문이다. 안쪽에서 바로 쓰면 오류가 난다.

비슷한 함수도 있다. `RANK`는 순위가 같으면 같은 번호를 준다. 공동 1위를 모두 보고 싶을 때 쓴다.

## 데이터가 많아지면

```sql
CREATE INDEX ix_device_log_latest
    ON device_log (device_id, logged_at, id);
```

장치, 시간 순서의 인덱스가 있으면 정렬할 일이 줄어든다.

그래도 번호를 매기려면 기록을 모두 읽어야 할 수 있다. 장치는 천 개인데 기록이 수억 건이라면 마지막 상태를 장치 테이블에 따로 저장하는 방법도 있다. 읽기는 빨라지지만 기록을 남길 때 두 곳을 함께 고쳐야 한다. 둘이 어긋나지 않도록 한 트랜잭션으로 묶는다.

## 확인할 때 넣어 볼 데이터

- 기록이 하나뿐인 장치
- 기록이 하나도 없는 장치. 화면에 나와야 한다면 장치 테이블에서 시작해 `LEFT JOIN`한다.
- 마지막 시간이 같은 기록이 두 개인 장치

세 번째를 빼먹기 쉽다. 여러 건을 한 번에 저장하는 코드가 있으면 실제로 자주 생긴다.
