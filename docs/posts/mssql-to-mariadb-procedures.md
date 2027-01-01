---
title: "MSSQL 프로시저를 MariaDB로 옮길 때 달라지는 것"
description: "문법 오류는 금방 찾는다. 오류 없이 다른 결과를 내는 차이가 더 어렵다. 옮기면서 확인할 목록."
category: database
date: 2019-07-01
updated: 2027-01-01
period: half
---

같은 기능을 SQL Server와 MariaDB에서 모두 돌려야 할 때가 있다. 프로시저를 옮기다 보면 함수 이름을 바꾸는 일이 먼저 눈에 들어온다. 그 일은 오류 메시지를 따라가면 끝난다.

## 이름만 바꾸면 되는 것

```sql
CREATE PROCEDURE dbo.find_policy
    @id int
AS
BEGIN
    SET NOCOUNT ON;

    SELECT TOP 1 id,
           name + ' (' + ISNULL(memo, '-') + ')' AS label,
           GETDATE() AS read_at
    FROM policy
    WHERE id = @id;
END
```

```sql
DELIMITER //
CREATE PROCEDURE find_policy(IN p_id INT)
BEGIN
    SELECT id,
           CONCAT(name, ' (', IFNULL(memo, '-'), ')') AS label,
           NOW() AS read_at
    FROM policy
    WHERE id = p_id
    LIMIT 1;
END //
DELIMITER ;
```

| SQL Server | MariaDB |
|---|---|
| `TOP 1` | `LIMIT 1` |
| `GETDATE()` | `NOW()` |
| `ISNULL(a, b)` | `IFNULL(a, b)` |
| `SCOPE_IDENTITY()` | `LAST_INSERT_ID()` |
| `#temp` | `CREATE TEMPORARY TABLE` |
| `[name]` | `` `name` `` |

`ISNULL`은 MariaDB에도 있다. 값을 하나만 받아서 null인지 알려 주는 다른 함수다.

## 오류 없이 결과가 달라지는 것

**문자열 더하기.** MariaDB에서 `+`는 숫자 계산이다. `'a' + 'b'`는 오류 대신 `0`이 나온다. 이름이 나와야 할 자리에 0이 보이면 여기를 확인한다.

**`CONCAT`과 null.** SQL Server의 `CONCAT`은 null을 빈 문자열로 본다. MariaDB에서는 하나라도 null이면 전체가 null이 된다. 비어 있을 수 있는 값은 `IFNULL`로 감싼다.

**정수 나누기.** `5 / 2`는 SQL Server에서 `2`, MariaDB에서 `2.5`다. 비율이나 페이지 수를 계산하는 곳에서 차이가 난다. MariaDB에서 몫만 필요하면 `5 DIV 2`를 쓴다.

**대소문자.** 두 쪽 모두 데이터 정렬 설정에 따라 달라진다. 한쪽에서 중복이던 값이 다른 쪽에서는 중복이 아닐 수 있다.

## 매개변수 이름이 컬럼과 같을 때

SQL Server의 매개변수는 `@id`처럼 표시가 붙어서 헷갈릴 일이 없다. MariaDB에는 그 표시가 없다.

```sql
CREATE PROCEDURE count_policy(IN id INT)
BEGIN
    SELECT COUNT(*) FROM policy WHERE id = id;
END
```

`@`만 떼고 옮기면 이런 코드가 된다. `id = id`의 양쪽이 모두 매개변수를 가리켜 조건이 늘 참이다. 세 건이 있는 테이블에서 실행해 보니 한 건을 찾아 달라는 요청에 `3`이 나왔다. `SELECT`라면 이상한 숫자로 끝나지만 `DELETE`였다면 모두 지워진다.

매개변수에 `p_`를 붙이는 규칙 하나로 막을 수 있다.

## 오류가 났을 때

SQL Server의 `TRY...CATCH`는 MariaDB의 핸들러로 옮긴다.

```sql
CREATE PROCEDURE rename_policy(IN p_id INT, IN p_name VARCHAR(50))
BEGIN
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    START TRANSACTION;
    UPDATE policy SET name = p_name WHERE id = p_id;
    INSERT INTO policy_history (policy_id, name) VALUES (p_id, p_name);
    COMMIT;
END
```

`RESIGNAL`을 빼면 롤백만 하고 정상으로 끝난 것처럼 보인다. 부르는 쪽에서 실패를 알 수 있게 꼭 다시 던진다.

## 두 벌을 계속 맞추는 방법

한 번 옮기는 것보다 그 뒤에 두 벌을 같게 유지하는 일이 더 어렵다.

- 두 데이터베이스에 같은 데이터를 넣고 같은 값으로 호출해 결과를 비교한다.
- 비교할 데이터에 null, 빈 문자열, 0건, 한글을 넣는다.
- 한쪽을 고치면 다른 쪽도 같은 커밋에서 고친다.

새로 만드는 기능이라면 계산을 애플리케이션 코드로 옮기는 것도 생각해 본다. SQL이 단순할수록 두 데이터베이스의 차이도 줄어든다.
