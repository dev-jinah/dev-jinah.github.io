---
title: "Heap slowly filling up? Check Hibernate's query plan cache"
description: "It looks like a memory leak, but it may be a cache. Why every new IN clause size adds a query plan, and how to stop it."
category: java-spring
date: 2023-01-01
updated: 2027-01-01
period: half
---

The server is fine after a restart, but a few days later the heap is full. You look for code that keeps collecting objects and find nothing. One place to check is Hibernate's query plan cache.

## Hibernate remembers every query it has parsed

Hibernate keeps the result of turning JPQL into SQL so that it does not have to parse the same query twice. The problem is `IN`. A different number of values counts as a different query.

```sql
select o from Order o where o.id in (?1)
select o from Order o where o.id in (?1, ?2)
select o from Order o where o.id in (?1, ?2, ?3)
```

If a screen can send anything from 1 to 1,000 IDs, there can be up to 1,000 plans, and the longer ones are larger. The cache holds 2,048 plans by default. With a small heap, memory can run out before that limit is reached.

## Look for it in a heap dump

Open the dump in Eclipse MAT and look at the dominator tree. If a name such as `QueryPlanCache` or `QueryInterpretationCache` is near the top, with rows of similar queries inside, you have found it. The class name depends on the Hibernate version.

## How to reduce it

```yaml
spring:
  jpa:
    properties:
      hibernate:
        query:
          in_clause_parameter_padding: true
          plan_cache_max_size: 512
```

`in_clause_parameter_padding` rounds the number of values up to a power of two. Five, six or seven values all use the query for eight, and the last value fills the empty places. A thousand possible queries become eleven.

`plan_cache_max_size` lowers the number of plans kept. If it is too small, Hibernate spends CPU parsing the same queries again. Turn on padding first and change this only if you need to.

## Check the query strings too

If you join values into the query string, every value makes a new query. That fills the cache and also opens the door to SQL injection.

With the Criteria API in Hibernate 5, numbers may be written into the SQL and not bound. You can change that with `hibernate.criteria.literal_handling_mode: bind`.

## After the fix

The heap will of course be lower after a restart, so that alone proves nothing. Watch it for as long as the problem used to take to appear. Look at memory right after each full GC. If that level stays flat, you are fine.
