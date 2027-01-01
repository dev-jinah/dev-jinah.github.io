---
title: "트랜잭션 로그가 디스크를 가득 채웠을 때"
description: "로그 파일은 지우면 안 되는 파일이다. 로그가 비워지지 않는 이유를 먼저 찾고, 복구 모델을 바꾸는 방법이 왜 마지막 선택인지 정리했다."
category: database
date: 2017-07-01
updated: 2027-01-01
period: half
---

데이터 파일은 몇 GB인데 로그 파일이 수십 GB까지 커져 있다. 디스크가 가득 차면 저장이 모두 실패하고 `9002` 오류가 난다.

이름이 로그라서 지워도 되는 기록처럼 보인다. 트랜잭션 로그는 서버가 갑자기 꺼졌을 때 데이터를 되살리는 데 쓰는 파일이다. 탐색기에서 지우면 데이터베이스가 열리지 않을 수 있다.

## 왜 비워지지 않는지 먼저 본다

```sql
SELECT name, recovery_model_desc, log_reuse_wait_desc
FROM sys.databases
WHERE name = 'shop';

DBCC SQLPERF (LOGSPACE);
```

`log_reuse_wait_desc`가 이유를 알려 준다.

- `LOG_BACKUP`: 로그 백업을 기다리고 있다. 가장 흔하다.
- `ACTIVE_TRANSACTION`: 끝나지 않은 트랜잭션이 있다. 열어 둔 채 잊은 작업을 찾는다.
- `AVAILABILITY_REPLICA`, `REPLICATION`: 다른 서버로 보내는 작업이 밀려 있다.
- `NOTHING`: 막는 것이 없다. 지난 작업 때문에 커진 채로 남은 파일이다.

복구 모델이 `FULL`이면 로그 백업을 해야 지난 기록이 비워진다. 전체 백업만 매일 하고 로그 백업을 하지 않으면 로그는 끝없이 커진다.

## 로그 백업부터 한다

```sql
BACKUP LOG shop
TO DISK = 'E:\backup\shop_log_20170706.trn';
```

같은 디스크에 공간이 없으면 다른 디스크에 저장한다. 백업이 끝나면 로그 안쪽은 비워지지만 파일 크기는 그대로다. 그다음에 줄인다.

```sql
USE shop;
DBCC SHRINKFILE (shop_log, 1024);
```

한 번에 줄지 않을 때도 있다. 지금 쓰는 부분이 파일 끝에 있으면 그렇다. 로그 백업을 한 번 더 한 뒤에 다시 실행한다.

## SIMPLE로 바꾸는 방법의 대가

검색하면 복구 모델을 `SIMPLE`로 바꾸고 줄인 뒤 `FULL`로 되돌리라는 답이 많이 나온다.

```sql
ALTER DATABASE shop SET RECOVERY SIMPLE;
DBCC SHRINKFILE (shop_log, 1024);
ALTER DATABASE shop SET RECOVERY FULL;

-- 이 백업을 해야 로그 백업을 다시 이어 갈 수 있다
BACKUP DATABASE shop
TO DISK = 'E:\backup\shop_full_20170706.bak';
```

빨리 끝나지만 그 순간 로그 백업의 연결이 끊어진다. 어제 백업에서 오늘 오후 2시로 되돌리는 일을 할 수 없게 된다. `FULL`로 되돌려 놓기만 해서는 다시 이어지지 않고, 전체 백업이나 차등 백업을 새로 해야 한다.

로그 백업을 둘 곳이 없고 서비스가 멈춰 있다면 쓸 수 있는 방법이다. 마지막 줄의 백업까지가 한 묶음이라는 것만 잊지 않으면 된다.

## 다시 생기지 않게 하려면

먼저 복구 모델이 필요에 맞는지 정한다.

- 어느 시점으로든 되돌릴 수 있어야 하면 `FULL`을 쓰고 로그 백업을 일정에 넣는다.
- 하루 전으로 돌아가도 괜찮은 데이터라면 `SIMPLE`로 둔다. 로그 백업은 필요 없다.

`FULL`로 두고 로그 백업을 하지 않는 상태가 가장 나쁘다. 디스크는 계속 차고, 원하는 시점으로 되돌릴 수도 없다.

로그를 매번 아주 작게 줄이는 것도 도움이 되지 않는다. 파일이 다시 커지는 동안 쓰기가 기다려야 한다. 평소에 필요한 크기로 두고, 사용률이 일정 수준을 넘으면 알림을 받는 편이 안전하다.
