---
title: "When a list page keeps getting slower: read only the columns you need"
description: "A few hundred rows, yet a slow response. Three queries that read too much, and how to fix them."
category: database
date: 2023-07-01
updated: 2027-01-01
period: half
---

The page was fast at first and slowed down as data grew. There is an index, and there are not that many rows. In that case, look at **how large each row is**, not only how many there are.

## The list loads the full content

Loading an entity with JPA fetches every column. If the table holds document bodies or long JSON, one list can read tens of megabytes, even though the page shows only a title and a date.

```java
public record DocumentRow(Long id, String title, Instant expiresAt) {}

List<DocumentRow> rows = queryFactory
        .select(Projections.constructor(DocumentRow.class,
                document.id, document.title, document.expiresAt))
        .from(document)
        .where(document.ownerId.eq(ownerId))
        .orderBy(document.id.desc())
        .limit(20)
        .fetch();
```

Choosing columns reduces what the database reads, what crosses the network and what fills the heap. The persistence context has nothing to track either.

If the body is almost always used separately, consider moving it to its own table.

## Reading everything to see whether anything exists

Some code checks whether a user has any documents by loading the whole list and calling `isEmpty()`. Even a count does more work than finding one row.

```java
boolean used = queryFactory
        .selectOne()
        .from(document)
        .where(document.ownerId.eq(ownerId))
        .fetchFirst() != null;
```

This stops as soon as it finds one.

## Loading every candidate to find a duplicate

To see whether a value already exists, code may load the whole group and compare in Java. It gets slower as the group grows. Put the value to compare in a column with a unique index. It is faster, and the database still protects you when two requests arrive together.

## Updating one row at a time

If every row gets the same value, do it once.

```java
@Modifying(flushAutomatically = true, clearAutomatically = true)
@Query("update Product p set p.badgeId = :badgeId where p.id in :ids")
int changeBadge(@Param("badgeId") Long badgeId, @Param("ids") List<Long> ids);
```

This query bypasses the persistence context. Without `clearAutomatically`, reading the same rows again in the transaction can return the old values. `@PreUpdate` does not run either, so set the modified time in the query.

If the number of values in `IN` varies a lot, look at the [query plan cache](./hibernate-query-plan-cache) as well.

## Measure before you change anything

1. Look at the SQL that is really sent.
2. Time the query and the building of the response separately.
3. Use `EXPLAIN` to see how many rows are read.
4. Change one thing and measure again.

If the query takes 10 ms and the page takes two seconds, another index will not help. The time is probably going into turning large data into objects and JSON.
