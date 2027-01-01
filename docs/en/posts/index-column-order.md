---
title: "Which column goes first in a composite index?"
description: "\"Put the most varied column first\" is only half right. Start from the conditions in your queries. Also, why pages repeat rows."
category: database
date: 2023-07-01
updated: 2027-01-01
period: half
---

A table stores product attributes as names and values. Finding red products is slow, so you want an index. Should it be `(name, value)` or `(value, name)`?

People often say to put the column with the most different values first. For this query alone, it makes almost no difference.

## When both conditions are equals

```sql
EXPLAIN
SELECT product_id
  FROM product_attribute
 WHERE name = 'color' AND value = 'red';
```

If both columns are compared with `=`, either order goes straight to the same rows. What decides the order is **your other queries**.

- If a page searches by `name` alone, use `(name, value)`.
- If a page searches by `value` alone, use `(value, name)`.

An index can only be used from the left. A phone book sorted by surname does not help if you know only the first name.

```sql
CREATE INDEX idx_attribute ON product_attribute (name, value);
```

## How to decide

1. Put columns compared with `=` first.
2. Put the columns you sort by next.
3. Put columns searched by range last. What comes after a range is hardly used for searching.
4. If there is still a choice, put the more varied column first.

The famous rule is the last one on the list.

## It helps with sorting too

```sql
SELECT id, title
  FROM post
 WHERE board_id = 3
 ORDER BY created_at DESC, id DESC
 LIMIT 20;
```

```sql
CREATE INDEX idx_board ON post (board_id, created_at, id);
```

In this index, posts are already in time order within each board. The database reads the first 20 and stops, with no sorting.

## Why id is in the sort

If you sort only by `created_at`, posts with the same time have no fixed order. A post from page 1 can appear again on page 2, or never appear at all. Adding the unique `id` at the end keeps the order the same.

You may worry that another sort column makes it slower. If it is in the index, no extra sorting is needed.

## Look at the length

Indexing a long string makes a large index and can hit a length limit. First ask whether the column really needs to be that long. You can index only the first part, but then it cannot be used for sorting.

## Before you add one

- Check whether it overlaps with the start of an existing index. If you have `(name, value)`, you usually do not need `(name)`.
- More indexes make writes slower. Compare how often you read and write.
- Test with a realistic amount of data. With little data, the database may ignore the index.
- Afterwards, use `EXPLAIN` to check that it is used and reads fewer rows.

Do not trust the feeling that it got faster. The data may already have been in memory from the previous run. Measure several times and ignore the first result.
