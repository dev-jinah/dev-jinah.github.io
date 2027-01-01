---
title: "Which procedures use this column?"
description: "Queries for finding what a column change will affect, in SQL Server and MariaDB, and the places a search cannot reach."
category: database
date: 2019-07-01
updated: 2027-01-01
period: half
---

You want to change a column. Java code is easy to search in an IDE, but procedures and views live inside the database, and you cannot open them one by one.

## SQL Server

The source of every procedure, function, view and trigger is in `sys.sql_modules`.

```sql
SELECT OBJECT_SCHEMA_NAME(object_id) AS schema_name,
       OBJECT_NAME(object_id) AS object_name
FROM sys.sql_modules
WHERE definition LIKE '%discount[_]rate%'
ORDER BY object_name;
```

In `LIKE`, `_` stands for any single character, so a plain underscore would also match `discountXrate`. Write it as `[_]`.

Older examples often use `syscomments`. Avoid it. It stores long definitions in pieces, and a word that falls across two pieces is missed. `INFORMATION_SCHEMA.ROUTINES` has a limit as well: in SQL Server it holds only the first 4,000 characters.

To find tables that have such a column:

```sql
SELECT t.name AS table_name, c.name AS column_name
FROM sys.tables t
JOIN sys.columns c ON c.object_id = t.object_id
WHERE c.name LIKE '%discount%'
ORDER BY t.name;
```

## MariaDB

```sql
SELECT routine_type, routine_name
FROM information_schema.routines
WHERE routine_schema = 'shop'
  AND routine_definition LIKE '%discount\_rate%';

SELECT table_name, column_name
FROM information_schema.columns
WHERE table_schema = 'shop'
  AND column_name LIKE '%discount%';
```

Search views in `information_schema.views` (`view_definition`) and triggers in `information_schema.triggers` (`action_statement`). If you have no right to see a procedure's source, the definition is empty. When the result looks too short, check your permissions first.

## What a search will not find

No results does not mean you are safe.

- SQL built from pieces of text may have the column name split up.
- `SELECT *` uses the column without naming it.
- Mapper files, batch settings and reporting tools contain SQL too.
- A name in a comment is still a match. A long list does not mean everything on it has to change.

So do not rename or drop a column in one step. Add the new one, move the code over, watch it for a while, and remove the old one last.

## Keep the definitions in Git

If you need this search often, export the procedures to files and manage them in Git. You can then search them together with the code and see who changed what, when and why. A database on its own only remembers the latest version.
