---
title: "조직도처럼 깊이를 모르는 데이터를 DB에 저장하기"
description: "부서 아래에 부서가 있고 언제든 옮겨진다. 저장 방식 세 가지를 비교하고, 옮길 때 꼭 막아야 하는 실수를 정리했다."
category: database
date: 2019-07-01
updated: 2027-01-01
period: half
---

부서, 메뉴, 댓글, 상품 분류는 모양이 같다. 아래로 몇 단계가 이어질지 모르고, 통째로 다른 곳으로 옮겨진다. 화면에서는 잘라내기와 붙여넣기로 보이는 일이 데이터베이스에서는 어떻게 될까?

## 세 가지 방법

| 방법 | 저장하는 것 | 하위 전체 조회 | 옮기기 |
|---|---|---|---|
| 부모만 저장 | `parent_id` | 재귀 쿼리 | 한 행만 고친다 |
| 경로 저장 | `/1/2/4/` | `LIKE '/1/2/%'` | 하위의 경로를 모두 고친다 |
| 관계 모두 저장 | 조상과 자손의 쌍 | 조인 한 번 | 쌍을 지우고 다시 만든다 |

나는 부모만 저장하는 방법에서 시작하기를 권한다. 옮길 때 한 행만 고치면 되고, 데이터가 서로 어긋날 수 없기 때문이다. 나머지 둘은 같은 사실을 두 번 저장한다. 조회가 정말 느리다는 것을 확인한 뒤에 더해도 늦지 않다.

```sql
CREATE TABLE department (
    id        BIGINT      PRIMARY KEY,
    parent_id BIGINT      NULL,
    name      VARCHAR(50) NOT NULL,
    sort_no   INT         NOT NULL DEFAULT 0,
    FOREIGN KEY (parent_id) REFERENCES department (id)
);
```

예전에는 재귀 쿼리를 쓸 수 없는 데이터베이스가 많아서 다른 방법이 꼭 필요했다. MariaDB는 10.2부터, MySQL은 8.0부터 지원한다.

## 전체를 한 번에 읽기

```sql
WITH RECURSIVE tree AS (
    SELECT id, parent_id, name, 0 AS depth,
           CAST(name AS CHAR(500)) AS path
    FROM department
    WHERE parent_id IS NULL

    UNION ALL

    SELECT d.id, d.parent_id, d.name, t.depth + 1,
           CONCAT(t.path, ' > ', d.name)
    FROM department d
    JOIN tree t ON d.parent_id = t.id
)
SELECT * FROM tree ORDER BY path;
```

깊이와 경로까지 함께 나온다. 부서를 하나씩 열 때마다 쿼리를 보내는 방식이라면 부서가 300개일 때 쿼리도 300번 나간다.

수천 건까지는 재귀 쿼리도 필요 없을 때가 많다. 모두 읽어서 화면이나 서버에서 묶는다.

```js
const toTree = (rows) => {
  const nodes = new Map(rows.map((row) => [row.id, { ...row, children: [] }]))
  const roots = []

  for (const node of nodes.values()) {
    const parent = nodes.get(node.parentId)
    if (parent) parent.children.push(node)
    else roots.push(node)
  }
  return roots
}
```

## 옮길 때 막아야 하는 것

개발팀을 개발팀 아래의 웹팀 밑으로 옮기면 어떻게 될까? 두 부서가 서로를 부모로 가리키며 전체에서 떨어져 나간다. 맨 위에서 내려오는 쿼리에는 보이지 않으니 화면에서 부서가 사라진다. 지워지지는 않았는데 찾을 수 없다.

```sql
WITH RECURSIVE sub AS (
    SELECT id FROM department WHERE id = :movingId
    UNION ALL
    SELECT d.id FROM department d JOIN sub s ON d.parent_id = s.id
)
SELECT COUNT(*) FROM sub WHERE id = :newParentId;
```

옮길 부서의 하위에 새 부모가 있으면 거절한다. 자기 자신도 여기에 포함된다.

확인과 수정 사이에 다른 사람이 옮길 수도 있다. 두 사람이 A를 B 밑으로, B를 A 밑으로 동시에 옮기면 둘 다 확인을 통과한다. 조직 개편은 자주 하는 일이 아니므로 옮기는 작업은 한 번에 하나씩만 하도록 잠그는 방법이 단순하고 안전하다.

## 지울 때 정할 것

하위가 있는 부서를 지우면 어떻게 할까? 함께 지울지, 위로 올릴지, 거절할지 업무에서 정해야 한다. 기본은 거절을 권한다. `ON DELETE CASCADE`는 한 번의 실수로 아래를 모두 지운다.

부서가 바뀌기 전의 기록도 생각한다. 작년 보고서는 작년의 조직도로 봐야 할 수 있다. 기록에 부서 번호만 남기면 이름과 위치가 지금 것으로 보인다. 필요하면 그때의 이름을 함께 저장한다.

## 언제 다른 방법으로 바꿀까

- 깊은 하위 전체를 집계하는 조회가 잦고, 재귀 쿼리가 느리다는 것을 실행 계획으로 확인했다.
- 옮기는 일은 드물고 읽는 일은 아주 많다.

이때는 관계를 모두 저장하는 테이블을 더한다. `parent_id`는 그대로 두고 그것을 기준으로 다시 만들 수 있게 한다. 어긋났을 때 무엇이 맞는지 정해져 있어야 한다.
