---
title: "SQL Server가 서버 메모리를 거의 다 쓰는 이유"
description: "작업 관리자에서 메모리가 가득 차 보여도 누수가 아닐 수 있다. 기본값의 의미와 상한을 정하는 기준."
category: database
date: 2017-07-01
updated: 2027-01-01
period: half
---

작업 관리자를 열었더니 SQL Server가 메모리를 거의 다 쓰고 있다. 다시 시작하면 내려갔다가 며칠 뒤에 또 가득 찬다. 메모리 누수처럼 보인다.

## 일부러 그렇게 만들어졌다

SQL Server는 디스크에서 읽은 데이터를 메모리에 남겨 둔다. 같은 데이터를 다시 찾을 때 디스크를 읽지 않으려는 것이다. 메모리가 많을수록 빨라지므로 허락된 만큼 계속 쓴다.

문제는 허락된 양이다. `max server memory`의 기본값은 `2147483647`MB다. 사실상 제한이 없다는 뜻이다. 운영체제가 메모리가 모자란다고 알리면 SQL Server도 줄이지만, 그사이에 다른 프로그램이 느려지거나 접속이 끊길 수 있다.

## 지금 상태 확인하기

```sql
SELECT physical_memory_in_use_kb / 1024 AS used_mb
FROM sys.dm_os_process_memory;

SELECT name, value_in_use
FROM sys.configurations
WHERE name = 'max server memory (MB)';
```

작업 관리자의 숫자는 설정에 따라 실제보다 작게 보일 때가 있다. 데이터베이스 안에서 묻는 쪽이 정확하다.

## 상한 정하기

```sql
EXEC sp_configure 'show advanced options', 1;
RECONFIGURE;

EXEC sp_configure 'max server memory (MB)', 24576;
RECONFIGURE;
```

메모리가 32GB인 서버에서 SQL Server에 24GB까지 허락하는 예다. [Microsoft 문서](https://learn.microsoft.com/en-us/sql/database-engine/configure-windows/server-memory-server-configuration-options)는 다른 프로그램이 쓰지 않는 메모리의 75% 정도를 출발점으로 권한다. 같은 서버에서 웹 서버나 배치가 함께 돈다면 그 몫을 먼저 뺀다.

예전에는 설정을 바꾼 뒤 서비스를 다시 시작해야 한다고 적어 둔 글이 많았다. 이 값은 `RECONFIGURE`를 실행하면 바로 적용된다. 줄였다면 메모리가 내려오는 데 시간이 조금 걸린다.

숫자의 단위는 MB다. GB로 착각해 `24`를 넣으면 SQL Server가 쓸 메모리가 거의 없어져 다시 시작되지 않을 수도 있다.

## 정말 메모리가 모자란 경우

상한을 정했는데도 느리다면 반대로 메모리가 부족한지 본다.

- 디스크 읽기가 계속 높은가? 필요한 데이터가 메모리에 들어가지 못하고 있다.
- 큰 테이블을 통째로 읽는 쿼리가 있는가? 메모리를 늘리기 전에 인덱스와 쿼리를 고친다.
- 다시 시작한 직후에만 느린가? 메모리가 비어 있어서 그렇다. 쓰다 보면 나아진다.

메모리가 가득 차 보인다고 정기적으로 다시 시작하는 것은 도움이 되지 않는다. 어렵게 채워 둔 데이터를 버리고 디스크에서 다시 읽게 만든다.

## 다른 서버 프로그램도 비슷하다

MariaDB의 `innodb_buffer_pool_size`나 Java의 힙도 생각은 같다. 빈 메모리는 쓰이지 않는 메모리라서 프로그램은 가능한 만큼 쓰려고 한다. 얼마나 쓰는지 놀라기 전에 얼마까지 허락했는지부터 본다.
