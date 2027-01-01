---
title: "이 컬럼을 쓰는 프로시저는 어디 있을까"
description: "컬럼 이름을 바꾸기 전에 영향을 받는 곳을 찾는 쿼리. SQL Server와 MariaDB에서 쓰는 방법과 검색으로 찾지 못하는 것들."
category: database
date: 2019-07-01
updated: 2027-01-01
period: half
---

컬럼 하나를 바꾸려고 한다. Java 코드는 IDE에서 찾으면 되는데 프로시저와 뷰는 데이터베이스 안에 있다. 하나씩 열어 볼 수는 없다.

## SQL Server

프로시저, 함수, 뷰, 트리거의 내용은 `sys.sql_modules`에 들어 있다.

```sql
SELECT OBJECT_SCHEMA_NAME(object_id) AS schema_name,
       OBJECT_NAME(object_id) AS object_name
FROM sys.sql_modules
WHERE definition LIKE '%discount[_]rate%'
ORDER BY object_name;
```

`_`는 `LIKE`에서 아무 글자 하나를 뜻한다. 그대로 쓰면 `discountXrate`도 찾으므로 `[_]`로 감싼다.

오래된 예제에는 `syscomments`가 자주 나온다. 이 방법은 쓰지 않는 편이 좋다. 긴 내용을 여러 조각으로 나눠 저장해서 찾는 단어가 조각 사이에 걸치면 놓친다. `INFORMATION_SCHEMA.ROUTINES`의 내용도 SQL Server에서는 앞의 4,000자만 들어 있다.

테이블에 그런 컬럼이 있는지는 이렇게 찾는다.

```sql
SELECT t.name AS table_name, c.name AS column_name
FROM sys.tables t
JOIN sys.columns c ON c.object_id = t.object_id
WHERE c.name LIKE '%discount%'
ORDER BY t.name;
```

## MariaDB

```sql
SELECT routine_type, routine_name
FROM information_schema.routines
WHERE routine_schema = 'shop'
  AND routine_definition LIKE '%discount\_rate%';

SELECT table_name, column_name
FROM information_schema.columns
WHERE table_schema = 'shop'
  AND column_name LIKE '%discount%';
```

뷰는 `information_schema.views`의 `view_definition`, 트리거는 `information_schema.triggers`의 `action_statement`에서 따로 찾는다. 내용을 볼 권한이 없는 프로시저는 비어 있으므로 결과가 적다면 권한부터 확인한다.

## 찾아도 나오지 않는 것

검색 결과가 0건이라고 안심하기는 이르다.

- 문자열을 이어 붙여 만드는 SQL은 컬럼 이름이 나뉘어 있을 수 있다.
- `SELECT *`를 쓰는 곳에는 컬럼 이름이 없다.
- 애플리케이션의 Mapper 파일, 배치 설정, 보고서 도구에도 SQL이 있다.
- 주석에만 이름이 있어도 결과에 나온다. 반대로 많이 나왔다고 모두 고쳐야 하는 것은 아니다.

그래서 이름을 바꾸거나 지울 때는 한 번에 끝내지 않는다. 새 컬럼을 더하고, 쓰는 곳을 옮기고, 한동안 지켜본 뒤에 예전 컬럼을 지운다.

## 정의를 Git에 두기

이 검색이 자주 필요하다면 프로시저의 내용을 파일로 꺼내 Git에서 관리하는 편이 낫다. 코드와 함께 검색할 수 있고, 누가 언제 왜 바꿨는지도 남는다. 데이터베이스 안에만 있으면 마지막 모습만 남는다.
