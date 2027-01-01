---
title: "변경 이력 테이블, 지울 날까지 설계하기"
description: "이력은 쌓기만 하고 지우지 않는다. MariaDB 파티션으로 오래된 데이터를 한 번에 정리하고 조회도 빠르게 하는 방법."
category: database
date: 2022-07-01
updated: 2027-01-01
period: half
---

누가 언제 무엇을 바꿨는지 남기는 테이블은 만들 때는 쉽다. 몇 년이 지나 가장 큰 테이블이 됐을 때가 문제다. 오래된 것을 지우려고 `DELETE`를 실행하면 몇 시간씩 걸리고, 지운 뒤에도 디스크 공간은 그대로다.

## 기간별로 나눠 담기

```sql
CREATE TABLE audit_log (
    id         BIGINT       NOT NULL AUTO_INCREMENT,
    actor      VARCHAR(100) NOT NULL,
    action     VARCHAR(20)  NOT NULL,
    target     VARCHAR(200) NOT NULL,
    detail     TEXT,
    created_at DATETIME     NOT NULL,
    PRIMARY KEY (id, created_at),
    KEY idx_target (target, created_at)
)
PARTITION BY RANGE (TO_DAYS(created_at)) (
    PARTITION p2026q4 VALUES LESS THAN (TO_DAYS('2027-01-01')),
    PARTITION p2027q1 VALUES LESS THAN (TO_DAYS('2027-04-01')),
    PARTITION pmax    VALUES LESS THAN MAXVALUE
);
```

겉으로는 테이블 하나지만 분기마다 다른 파일에 저장된다. 지울 때는 파일을 통째로 버린다.

```sql
ALTER TABLE audit_log DROP PARTITION p2026q4;
```

행이 아무리 많아도 금방 끝나고 공간도 바로 돌아온다.

## 기본 키에 날짜가 들어간 이유

MariaDB와 MySQL에서는 모든 유일 키에 파티션을 나누는 컬럼이 들어 있어야 한다. 그래서 기본 키가 `(id, created_at)`이다. 대신 `id`만으로는 유일하다고 보장되지 않는다. 외래 키도 쓸 수 없다.

이력 테이블에는 이 제약이 대개 괜찮다. 주문이나 회원처럼 다른 테이블과 이어진 데이터라면 다시 생각해야 한다.

## 날짜 조건이 없으면 모두 뒤진다

`created_at` 조건이 있으면 그 기간의 파티션만 읽는다. 없으면 모든 파티션을 읽는다. 오히려 나누기 전보다 느릴 수 있다. 조회 화면에는 기간을 꼭 넣게 하고 기본값은 최근 한 달 정도로 둔다.

`EXPLAIN`의 `partitions` 칸에서 몇 개를 읽는지 확인할 수 있다.

## 다음 분기를 미리 만들기

`pmax`는 안전망이다. 정해 둔 기간을 넘은 데이터가 여기로 들어간다. 이것이 없으면 마지막 기간이 지난 순간 저장이 실패한다.

다음 분기가 되기 전에 `pmax`를 나눈다.

```sql
ALTER TABLE audit_log REORGANIZE PARTITION pmax INTO (
    PARTITION p2027q2 VALUES LESS THAN (TO_DAYS('2027-07-01')),
    PARTITION pmax    VALUES LESS THAN MAXVALUE
);
```

`pmax`가 비어 있을 때 하면 금방 끝난다. 데이터가 쌓인 뒤에는 옮기느라 오래 걸린다. 달력에 적어 두지 말고 스케줄 작업으로 만들고, `pmax`에 행이 생기면 알림을 받는다.

## 무엇을 남길까

- 누가, 언제, 무엇을, 어떤 값에서 어떤 값으로 바꿨는지 남긴다. 요청 본문만 남기면 바꾸기 전 값을 알 수 없다.
- 비밀번호, 토큰, 개인키는 저장하기 전에 가린다.
- 이름이나 전화번호가 들어간다면 얼마나 보관해도 되는지 확인한다. 이력도 개인정보다.
- 실패한 시도도 남길지 정한다. 권한이 없는 접근은 남겨 둘 가치가 있다.

## 정말 필요할 때만

수백만 행 정도라면 인덱스와 나눠서 지우는 작업으로 충분하다. 파티션은 기간별로 지워야 하고, 조회에 항상 기간이 들어가고, 데이터가 계속 커질 때 쓴다. 세 가지 가운데 하나라도 아니라면 복잡해지기만 할 수 있다.
