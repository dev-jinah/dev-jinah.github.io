---
title: "데이터를 지웠는데 SQL Server 파일 크기가 그대로인 이유"
description: "오래된 로그를 지워도 디스크 여유 공간은 늘지 않는다. 파일 크기와 사용량의 차이, SHRINKFILE 옵션과 줄이기 전에 생각할 점."
category: database
date: 2017-01-01
updated: 2027-01-01
period: half
---

디스크가 가득 차서 오래된 로그를 수백만 건 지웠다. 삭제는 잘 끝났는데 디스크의 여유 공간은 그대로다. 삭제가 잘못된 것일까?

정상이다. SQL Server는 행을 지우고 생긴 빈 공간을 운영체제에 바로 돌려주지 않는다. 다음에 들어올 데이터를 위해 파일 안에 남겨 둔다.

## 파일 크기와 실제 사용량을 나눠서 본다

```sql
SELECT name,
       size / 128 AS file_mb,
       CAST(FILEPROPERTY(name, 'SpaceUsed') AS int) / 128 AS used_mb
FROM sys.database_files;
```

페이지 하나가 8KB라서 128로 나누면 MB가 된다. `file_mb`는 디스크에서 차지하는 크기이고 `used_mb`는 그 안에서 쓰는 양이다. 둘의 차이가 줄일 수 있는 최대치다.

사용량도 줄지 않았다면 파일을 줄이기 전에 테이블을 먼저 살펴봐야 한다. 지운 테이블이 가장 큰 테이블이 맞는지, 클러스터형 인덱스가 없는 테이블인지 확인한다. 클러스터형 인덱스가 없으면 `DELETE` 뒤에도 빈 페이지가 테이블에 남을 수 있다.

## 파일 줄이기

```sql
-- 20GB까지 줄인다. 단위는 MB다
DBCC SHRINKFILE (shop_data, 20480);
```

옵션에는 `NOTRUNCATE`와 `TRUNCATEONLY`가 있다. 이름이 비슷해서 헷갈리기 쉽다.

- `NOTRUNCATE`는 파일 뒤쪽의 페이지를 앞쪽 빈자리로 옮긴다. 파일 크기는 그대로다.
- `TRUNCATEONLY`는 파일 끝에 붙어 있는 빈 공간만 잘라 낸다. 페이지를 옮기지 않는다.

`TRUNCATEONLY`만 실행하면 파일이 조금밖에 줄지 않을 때가 있다. 파일 끝에 데이터가 한 조각이라도 있으면 거기서 멈추기 때문이다.

```sql
DBCC SHRINKFILE (shop_data, NOTRUNCATE);   -- 1
DBCC SHRINKFILE (shop_data, TRUNCATEONLY); -- 2
```

이 순서로 실행하면 줄어든다. 크기를 지정해 `SHRINKFILE`을 실행하면 두 단계를 함께 처리하므로 보통은 앞의 한 줄로 충분하다.

## 줄이고 나면 인덱스가 흐트러진다

페이지를 뒤에서 앞으로 옮기다 보면 인덱스의 순서가 뒤섞인다. [Microsoft 문서](https://learn.microsoft.com/en-us/sql/relational-databases/databases/shrink-a-file)도 축소한 뒤에 인덱스를 다시 만들 것을 권한다. 그런데 인덱스를 다시 만들 때도 빈 공간이 필요해서 파일이 다시 커진다. 사용량에 딱 맞춰 줄이지 말고 여유를 남겨 두는 편이 낫다.

그래서 축소는 정기 작업으로 넣지 않는다. 매주 줄이고 매주 다시 커진다면 그만큼이 원래 필요한 크기다. 데이터를 한 번에 많이 지웠고 앞으로 그만큼 늘지 않을 때 한 번 하는 작업으로 생각한다. 같은 이유로 `AUTO_SHRINK`도 꺼 둔다.

## 지울 때는 조금씩

수백만 건을 한 번에 지우면 그 기록이 트랜잭션 로그에 쌓인다. 데이터를 지워 공간을 만들려다가 로그 파일이 디스크를 채울 수 있다.

```sql
DECLARE @rows int = 1;

WHILE @rows > 0
BEGIN
    DELETE TOP (5000)
    FROM access_log
    WHERE created_at < '2017-04-01';

    SET @rows = @@ROWCOUNT;
END
```

지우기 전에는 백업을 확인하고, 같은 조건으로 `SELECT COUNT(*)`를 먼저 실행해 본다. 세어 볼 때와 지울 때의 날짜가 다르면 생각보다 많은 데이터가 사라진다.

## 다시 차지 않게 하기

로그처럼 계속 쌓이는 테이블은 처음부터 보관 기간을 정한다. 기간별로 파티션을 나눠 두면 오래된 구간을 통째로 비울 수 있어 `DELETE`보다 빠르고 로그도 적게 남는다.
