---
title: "Illegal mix of collations: 글자 둘을 비교하지 못할 때"
description: "내 PC에서는 되는 조회가 서버에서는 오류가 난다. 데이터 정렬이 섞이는 세 곳과 뷰에서 유독 헷갈리는 이유."
category: database
date: 2021-01-01
updated: 2027-01-01
period: half
---

```text
ERROR 1267 (HY000): Illegal mix of collations
(utf8mb4_unicode_ci,COERCIBLE) and (utf8mb4_general_ci,COERCIBLE) for operation '='
```

`WHERE state = '3'`처럼 단순한 조건에서 이런 오류가 난다. 내 도구에서 실행하면 잘 되는데 애플리케이션에서만 실패하기도 한다.

## 데이터 정렬은 비교하는 규칙이다

글자를 저장하는 방식이 문자 집합이고, 두 글자가 같은지와 어느 쪽이 먼저인지를 정하는 규칙이 데이터 정렬(collation)이다. `A`와 `a`를 같다고 볼지도 여기서 정한다. 서로 다른 규칙을 쓰는 두 값을 비교하라고 하면 데이터베이스는 어느 규칙을 따를지 몰라 멈춘다.

## 섞이는 곳은 세 군데다

**테이블과 컬럼.** 오래된 테이블과 새 테이블의 설정이 다르면 연결할 때 오류가 난다.

**접속.** SQL에 직접 쓴 `'3'` 같은 글자는 접속의 규칙을 따른다. 그래서 도구와 애플리케이션의 결과가 다를 수 있다.

**뷰와 프로시저.** 만들 때의 접속 규칙이 함께 저장된다. 이 부분을 놓치기 쉽다.

```sql
SELECT table_name, column_name, collation_name
FROM information_schema.columns
WHERE table_schema = 'shop'
  AND collation_name <> 'utf8mb4_unicode_ci';

SELECT table_name, collation_connection
FROM information_schema.views
WHERE table_schema = 'shop';

SELECT routine_name, collation_connection
FROM information_schema.routines
WHERE routine_schema = 'shop';
```

## 뷰에서 생기는 이유

```sql
CREATE VIEW v_file_state AS
SELECT id,
       CASE WHEN checked_at IS NULL THEN '1' ELSE '3' END AS state
FROM file_info;

SELECT * FROM v_file_state WHERE state = '3';
```

`state`는 뷰에서 만들어 낸 값이라 따로 정해진 규칙이 없다. 뷰를 만든 접속의 규칙을 따른다. 만든 사람과 조회하는 쪽의 접속 규칙이 다르면 처음에 본 오류가 나온다. 테이블을 아무리 살펴봐도 이상한 곳이 없는 까닭이다.

`COERCIBLE`이라는 단어가 힌트다. 직접 쓴 값이나 그런 값으로 만든 결과라는 뜻이다. 테이블의 컬럼이면 `IMPLICIT`라고 나온다. 둘 다 `COERCIBLE`이면 테이블보다 접속과 뷰를 먼저 본다.

규칙이 다른 접속으로 뷰를 만들고 조회해 보니 같은 오류가 그대로 재현됐다.

## 고치는 방법

급할 때는 비교하는 자리에 규칙을 적는다.

```sql
SELECT *
FROM product p
JOIN legacy_product l
  ON p.code = l.code COLLATE utf8mb4_unicode_ci;
```

어느 쪽에 붙이는지가 중요하다. `COLLATE`를 붙인 컬럼은 원래의 인덱스를 쓰지 못할 수 있으므로 작은 테이블 쪽에 붙인다.

제대로 고치려면 규칙을 하나로 맞춘다.

```sql
ALTER TABLE legacy_product
CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

큰 테이블에서는 오래 걸리고 그동안 쓰기가 막힐 수 있다. 외래 키로 연결된 테이블도 함께 바꿔야 한다. 규칙이 바뀌면 다르던 값이 같아져 `UNIQUE`에서 실패할 수도 있으니 중복을 먼저 조회한다. 뷰와 프로시저는 접속 규칙을 맞춘 다음 다시 만든다.

## 다시 생기지 않게 하기

기본값에 맡기면 서버를 올릴 때 또 섞인다. MariaDB는 11.6부터 기본 문자 집합이 `utf8mb4`, 기본 정렬이 `utf8mb4_uca1400_ai_ci`로 바뀌었다. 예전 서버에서 만든 테이블과 새 서버에서 만든 테이블이 달라지는 것이다.

- 데이터베이스와 테이블을 만들 때 문자 집합과 정렬을 모두 적는다.
- 접속 풀에서도 같은 값을 지정한다.
- 위의 조회를 배포 전 확인에 넣어 다른 것이 섞였는지 본다.
