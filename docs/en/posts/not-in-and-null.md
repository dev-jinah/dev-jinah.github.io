---
title: "One null in NOT IN makes every row disappear"
description: "You look for members who never borrowed a book and get nobody. Why a single null removes everything, and how to write it safely."
category: database
date: 2021-01-01
updated: 2027-01-01
period: half
---

Find the members who have never borrowed a book.

```sql
SELECT *
FROM member
WHERE id NOT IN (SELECT member_id FROM rental);
```

There are three members and only number 1 has borrowed anything, so you expect 2 and 3. You get no rows, and no error. This happens when `rental` has even one row where `member_id` is null.

## Comparing with null gives "unknown"

`NOT IN` asks whether the value differs from every item in the list. With the list `(1, NULL)` it becomes this:

```sql
id <> 1 AND id <> NULL
```

`id <> NULL` is neither true nor false. It is unknown. When conditions are joined with `AND` and one is unknown, the whole can never be true. `WHERE` keeps only rows that are true, so no member gets through.

You do not notice this with `IN`, because one match is enough to make it true. The trouble starts when a query that worked with `IN` gets a `NOT` added in front.

## Use NOT EXISTS

```sql
SELECT m.*
FROM member m
WHERE NOT EXISTS (
    SELECT 1 FROM rental r WHERE r.member_id = m.id
);
```

This asks whether the member has any rental. A row with a null member matches nobody, so it has no effect. The intention is also easier to read.

A `LEFT JOIN` gives the same result.

```sql
SELECT m.*
FROM member m
LEFT JOIN rental r ON r.member_id = m.id
WHERE r.id IS NULL;
```

The column you test must be one that can never be null, such as the primary key. Test a column that may be empty and you will also get members who do have rentals.

If you would like to keep `NOT IN`, remove the nulls first.

```sql
SELECT *
FROM member
WHERE id NOT IN (
    SELECT member_id FROM rental WHERE member_id IS NOT NULL
);
```

## When the list comes from Java

The same applies to a list passed in through MyBatis or JPA. One null inside it empties the result. Think about an empty list too, since `NOT IN ()` is often a syntax error. When there is nothing to exclude, leave the condition out and select everything.

## Stop it at the column

Ask whether a rental without a member makes any sense. If it does not, make the column `NOT NULL`. Having no nulls today is different from never being able to have one. This query starts being wrong, quietly, on the day the first null arrives.

Put one null row in your test data as well. Then you can tell a true zero from a false one.
