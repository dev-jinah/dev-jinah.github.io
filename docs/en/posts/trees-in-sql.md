---
title: "Storing data of unknown depth, such as an org chart"
description: "Departments sit inside departments and move at any time. Three ways to store them, and the mistake you must prevent when moving one."
category: database
date: 2019-07-01
updated: 2027-01-01
period: half
---

Departments, menus, comments and product categories have the same shape. You do not know how many levels there are, and whole branches get moved. On the screen it is cut and paste. What is it in the database?

## Three ways

| Method | What you store | Reading everything below | Moving |
|---|---|---|---|
| Parent only | `parent_id` | Recursive query | Change one row |
| Path | `/1/2/4/` | `LIKE '/1/2/%'` | Change the path of everything below |
| All relations | Every ancestor and descendant pair | One join | Delete and rebuild pairs |

I recommend starting with the parent only. A move changes one row, and the data cannot contradict itself. The other two store the same fact twice. You can add them later, once you have confirmed that reading is really too slow.

```sql
CREATE TABLE department (
    id        BIGINT      PRIMARY KEY,
    parent_id BIGINT      NULL,
    name      VARCHAR(50) NOT NULL,
    sort_no   INT         NOT NULL DEFAULT 0,
    FOREIGN KEY (parent_id) REFERENCES department (id)
);
```

Many databases used to lack recursive queries, which made the other methods necessary. MariaDB has had them since 10.2 and MySQL since 8.0.

## Read it all at once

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

This returns the depth and the path as well. If you send a query each time you open a department, 300 departments mean 300 queries.

Up to a few thousand rows, you often do not need recursion at all. Read everything and build the tree in the browser or on the server.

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

## What to prevent when moving

What happens if you move Development under the web team, which is itself inside Development? The two end up as each other's parent and break away from the rest. A query that starts from the top never reaches them, so the departments vanish from the screen. They were not deleted, but nobody can find them.

```sql
WITH RECURSIVE sub AS (
    SELECT id FROM department WHERE id = :movingId
    UNION ALL
    SELECT d.id FROM department d JOIN sub s ON d.parent_id = s.id
)
SELECT COUNT(*) FROM sub WHERE id = :newParentId;
```

If the new parent is somewhere below the department being moved, refuse. This covers the department itself too.

Someone else may move something between your check and your update. If one person moves A under B while another moves B under A, both checks pass. Reorganizing is not a frequent event, so the simple and safe answer is to lock and allow one move at a time.

## Decide what deleting means

What happens when you delete a department that has others inside? Delete them too, move them up, or refuse: the business has to decide. I recommend refusing by default. With `ON DELETE CASCADE`, one mistake removes everything below.

Think about records from before a change as well. Last year's report may need last year's chart. If a record keeps only the department number, it shows today's name and position. Store the name from that time if you need it.

## When to move to another method

- You often add up everything below a deep branch, and the execution plan shows that the recursive query is slow.
- Moves are rare and reads are very frequent.

Then add a table with all the relations. Keep `parent_id`, and make sure the table can be rebuilt from it. When the two disagree, it must be clear which one is right.
