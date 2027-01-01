---
title: "Illegal mix of collations: when two strings cannot be compared"
description: "A query that works on your machine fails on the server. The three places collations get mixed, and why views are so confusing."
category: database
date: 2021-01-01
updated: 2027-01-01
period: half
---

```text
ERROR 1267 (HY000): Illegal mix of collations
(utf8mb4_unicode_ci,COERCIBLE) and (utf8mb4_general_ci,COERCIBLE) for operation '='
```

This appears for a condition as simple as `WHERE state = '3'`. Sometimes it works in your database tool and fails only in the application.

## A collation is a rule for comparing

A character set decides how text is stored. A collation decides whether two strings are equal and which comes first, including whether `A` equals `a`. Ask the database to compare two values that follow different rules, and it stops because it does not know which rule to use.

## There are three places to look

**Tables and columns.** If an old table and a new one have different settings, joining them fails.

**The connection.** Text written directly in the SQL, such as `'3'`, follows the connection's rule. That is why a tool and an application can give different results.

**Views and procedures.** They store the connection's rule from the moment they were created. This is the one people miss.

```sql
SELECT table_name, column_name, collation_name
FROM information_schema.columns
WHERE table_schema = 'shop'
  AND collation_name <> 'utf8mb4_unicode_ci';

SELECT table_name, collation_connection
FROM information_schema.views
WHERE table_schema = 'shop';

SELECT routine_name, collation_connection
FROM information_schema.routines
WHERE routine_schema = 'shop';
```

## Why it happens with views

```sql
CREATE VIEW v_file_state AS
SELECT id,
       CASE WHEN checked_at IS NULL THEN '1' ELSE '3' END AS state
FROM file_info;

SELECT * FROM v_file_state WHERE state = '3';
```

`state` is not a column in any table, so it has no rule of its own. It takes the rule of the connection that created the view. If the person who created it and the code that reads it connect with different rules, you get the error at the top. You can study the tables for hours and find nothing wrong.

The word `COERCIBLE` is a clue. It means a literal value, or something computed from one. A table column would say `IMPLICIT`. When both sides say `COERCIBLE`, look at the connection and the view before the tables.

I created a view with one collation and queried it with another, and got exactly this error.

## How to fix it

If you are in a hurry, state the rule where you compare.

```sql
SELECT *
FROM product p
JOIN legacy_product l
  ON p.code = l.code COLLATE utf8mb4_unicode_ci;
```

It matters which side you put it on. A column with `COLLATE` may no longer be able to use its index, so put it on the smaller table.

The real fix is to use one rule everywhere.

```sql
ALTER TABLE legacy_product
CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

On a large table this takes time and can block writes. Tables connected by foreign keys have to change together. Under the new rule, two values that used to differ may become equal and fail a `UNIQUE` constraint, so look for duplicates first. Then set the connection's collation and create the views and procedures again.

## Keep it from coming back

If you rely on defaults, an upgrade will mix them again. Since MariaDB 11.6 the default character set is `utf8mb4` and the default collation is `utf8mb4_uca1400_ai_ci`. Tables made on an old server and a new one will not match.

- Write both the character set and the collation when you create databases and tables.
- Set the same values in the connection pool.
- Run the queries above before each release to catch anything that differs.
