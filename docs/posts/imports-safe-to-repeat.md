---
title: "두 번 실행해도 안전한 데이터 연동 만들기"
description: "\"끝날 때까지 다시 실행하지 마세요\"라는 주의 문구가 필요한 연동은 언젠가 사고가 난다. 여러 번 실행해도 결과가 같게 만드는 구조."
category: batch-messaging
date: 2017-01-01
updated: 2027-01-01
period: half
---

다른 시스템의 직원 정보를 매일 밤 가져온다. 전날 데이터를 지우고 새로 받은 것을 넣는다. 가장 쉽게 만들 수 있는 방법이고, 잘 돌 때는 아무 문제가 없다.

2017년 필기에 이런 연동을 수동으로 실행하는 순서와 함께 주의 사항이 적혀 있다. 끝나기 전에 여러 번 실행하면 데이터가 사라질 수 있다는 내용이다. 주의 사항으로 막아야 한다면 구조를 고칠 때가 된 것이다.

## 지우고 다시 넣으면 생기는 일

- 지운 뒤 넣다가 실패하면 데이터가 비어 있다.
- 두 번 겹쳐 실행되면 한쪽이 넣은 것을 다른 쪽이 지운다.
- 연동하는 동안 조회한 사람은 직원이 없는 화면을 본다.
- 보내는 쪽이 실수로 빈 파일을 주면 모두 사라진다. 프로그램은 정상으로 끝난다.

마지막이 가장 무섭다. 오류가 나지 않기 때문이다.

## 받는 곳과 쓰는 곳을 나눈다

```sql
CREATE TABLE employee_import (
    run_id    BIGINT      NOT NULL,
    emp_no    VARCHAR(20) NOT NULL,
    name      VARCHAR(50) NOT NULL,
    dept_code VARCHAR(20) NOT NULL,
    PRIMARY KEY (run_id, emp_no)
);
```

받은 데이터를 먼저 따로 쌓는다. 실행할 때마다 번호(`run_id`)를 붙인다. 여기까지 실패해도 실제 테이블은 그대로다. 무엇을 받았는지도 남아서 나중에 "그날 어떤 값이 왔는가"에 답할 수 있다.

## 지우지 않고 맞춘다

```sql
INSERT INTO employee (emp_no, name, dept_code, active, last_run_id)
SELECT emp_no, name, dept_code, 1, run_id
FROM employee_import
WHERE run_id = :runId
ON DUPLICATE KEY UPDATE
    name        = VALUES(name),
    dept_code   = VALUES(dept_code),
    active      = 1,
    last_run_id = VALUES(last_run_id);

UPDATE employee
SET active = 0
WHERE last_run_id <> :runId
  AND active = 1;
```

있으면 고치고 없으면 넣는다. 이번에 오지 않은 사람은 지우지 않고 비활성으로 바꾼다. 두 문장은 한 트랜잭션으로 묶는다.

같은 `run_id`로 열 번 실행해도 결과가 같다. 중간에 실패했으면 그냥 다시 실행하면 된다. 비활성으로만 바꾸므로 잘못됐을 때 되돌리기도 쉽다.

지난 번호가 뒤늦게 실행되면 옛 데이터가 새 데이터를 덮는다. 마지막으로 반영한 번호보다 작으면 거절한다.

## 이상하면 멈춘다

```java
int before = employeeMapper.countActive();
int incoming = importMapper.countRows(runId);

if (incoming < before * 0.9) {
    throw new ImportRejectedException(
            "active=%d, incoming=%d".formatted(before, incoming));
}
```

어제 천 명이던 직원이 오늘 세 명이라면 퇴사보다 오류일 가능성이 크다. 기준을 넘게 줄면 반영하지 않고 사람에게 알린다. 정말 많이 바뀌는 날을 위해 확인하고 진행하는 방법도 하나 만들어 둔다.

기준이 10%인지 30%인지는 데이터마다 다르다. 지난 몇 달 동안 하루에 얼마나 바뀌었는지 보고 정한다.

## 겹쳐 실행되지 않게

이 구조라면 겹쳐 실행돼도 데이터가 사라지지는 않는다. 그래도 서로 기다리거나 비활성 처리가 엇갈릴 수 있으므로 한 번에 하나만 돌게 한다. 잠금은 마지막 안전장치로 두고, 잠금이 풀려도 망가지지 않는 구조를 먼저 만든다.

## 설계할 때 물어볼 것

- 중간에 멈추면 어떤 상태로 남는가?
- 같은 것을 두 번 실행하면 어떻게 되는가?
- 받은 데이터가 비어 있으면 어떻게 되는가?
- 어제로 되돌릴 수 있는가?
- 실행되지 않은 날을 누가 알아채는가?

마지막 질문에는 성공했을 때도 기록을 남기는 것으로 답한다. 실패 알림만 있으면 아예 시작하지 않은 날을 놓친다.
