---
title: "서비스를 멈추지 않고 백만 행 고치기"
description: "UPDATE 한 번으로 끝내면 안 되는 이유와 나눠서 커밋하는 스크립트. 연습, 확인, 되돌리기까지 준비하는 순서."
category: database
date: 2023-07-01
updated: 2027-01-01
period: half
---

회원 테이블에 등급 컬럼을 추가하고 기존 회원 백만 명에게 기본 등급을 넣어야 한다. SQL로는 한 줄이다. 그 한 줄이 서비스를 멈출 수 있다.

## 한 번에 하면 생기는 일

- 커밋할 때까지 모든 행이 잠긴다. 그동안 회원 정보를 고치는 요청이 기다린다.
- 중간에 실패하면 되돌리는 데도 오래 걸린다.
- 복제 서버가 같은 작업을 따라 하느라 뒤처진다.

그래서 작게 나누고, 나눌 때마다 커밋하고, 잠깐씩 쉰다.

## 스크립트

```python
import os
import time
import pymysql

BATCH = 1000
PAUSE = 0.2

conn = pymysql.connect(
    host=os.environ["DB_HOST"],
    user=os.environ["DB_USER"],
    password=os.environ["DB_PASSWORD"],
    database="shop",
    autocommit=False,
)

last_id = int(os.environ.get("START_ID", "0"))
total = 0

with conn.cursor() as cur:
    while True:
        cur.execute(
            "SELECT id FROM member WHERE id > %s AND grade_id IS NULL ORDER BY id LIMIT %s",
            (last_id, BATCH),
        )
        ids = [row[0] for row in cur.fetchall()]
        if not ids:
            break
        try:
            cur.execute("UPDATE member SET grade_id = 1 WHERE id IN %s AND grade_id IS NULL", (ids,))
            conn.commit()
        except Exception:
            conn.rollback()
            print(f"stopped after id={last_id}")
            raise
        total += cur.rowcount
        last_id = ids[-1]
        print(f"last_id={last_id} total={total}")
        time.sleep(PAUSE)
```

- **기본 키로 나아간다.** `OFFSET`을 쓰면 뒤로 갈수록 느려지고, 처리한 행이 조건에서 빠지면서 건너뛰는 행도 생긴다.
- **다시 실행해도 된다.** `grade_id IS NULL`인 행만 고치므로 중간에 멈춰도 처음부터 돌리면 된다.
- **사이에 쉰다.** 서비스의 쿼리가 끼어들 틈을 준다.
- **접속 정보를 적지 않는다.** 이런 스크립트는 메모장과 메신저를 떠돌기 쉽다.

## 새로 들어오는 행

스크립트가 도는 동안에도 회원은 가입한다. 새 코드가 등급을 넣도록 먼저 배포한 다음 기존 행을 채운다. 순서가 바뀌면 스크립트가 끝난 뒤에도 빈 행이 계속 생긴다. 자세한 순서는 [컬럼 하나를 바꾸는 여러 번의 배포](./expand-and-contract)에 적었다.

## 운영에 쓰기 전에

1. 운영과 비슷한 양의 데이터로 돌려 보고 시간을 잰다.
2. 전체가 몇 분 걸릴지 계산한다. 1,000행에 0.3초라면 백만 행은 5분이다.
3. 도중에 멈추고 다시 실행해 본다.
4. 바꾸기 전 값을 따로 저장한다. 되돌릴 방법이 없으면 시작하지 않는다.
5. 어떤 지표가 얼마를 넘으면 멈출지 정한다. 응답 시간과 복제 지연을 본다.

## 끝난 뒤

```sql
SELECT COUNT(*) FROM member WHERE grade_id IS NULL;
```

0이 나와야 한다. 숫자만 보지 말고 몇 건은 화면에서 직접 열어 본다. 스크립트가 고친 행 수와 예상한 행 수가 다르면 이유를 찾을 때까지 다음 단계로 가지 않는다.
