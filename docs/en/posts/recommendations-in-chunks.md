---
title: "Building recommendations for 300,000 products in ten seconds"
description: "I measured what changes when a batch job works in chunks and not one item at a time. Count the trips to the database before adding threads."
category: batch-messaging
date: 2025-07-01
updated: 2027-01-01
period: half
---

For each product, you want to prepare five recommendations in advance. Use related products if there are any, and fill the rest with popular ones. There are 300,000 products.

The first code that comes to mind is this.

```java
for (Long productId : productIds) {                       // 300,000 times
    List<Long> related = relatedMapper.findTop5(productId);
    List<Long> items = fillWithPopular(related, popularMapper.findTop20());
    items.forEach(item -> recommendMapper.insert(productId, item));
}
```

It is correct. With a hundred products, leave it as it is.

## Count the trips

One read, five writes and one commit make seven trips per product. For 300,000 products that is 2.1 million. If one trip to the database takes 1 ms, you spend 35 minutes just waiting. Hardly any of it is calculation.

If you add threads without reducing that number, several workers share the same 2.1 million trips. The database still has to handle them all.

## Work in chunks

```java
List<Long> popular = popularMapper.findTop20();
long lastId = 0;

while (true) {
    List<Long> ids = productMapper.findIdsAfter(lastId, 5_000);
    if (ids.isEmpty()) break;

    Map<Long, List<Long>> related = relatedMapper
            .findByProductIds(ids).stream()
            .collect(groupingBy(Related::productId,
                     mapping(Related::relatedId, toList())));

    List<Recommend> rows = ids.stream()
            .flatMap(id -> recommend(id, related.getOrDefault(id, List.of()), popular))
            .toList();

    recommendWriter.replace(ids, rows); // One chunk, one transaction
    lastId = ids.getLast();
}
```

Read 5,000 at a time, fetch their related products in one query, divide them up in memory, and save everything together.

I measured it with the database on the same machine, using 300,000 products and 540,000 related pairs.

| Method | Time |
|---|---|
| One at a time | About 3 minutes (estimated from 5,000) |
| 1,000 at a time | 9 to 11 seconds |
| 5,000 at a time | 9 to 10 seconds |

With no network in between, conditions favored the one-at-a-time version, and it was still about seventeen times slower. With the database on another server, the gap grows.

There is almost no difference between 1,000 and 5,000. Larger chunks gain nothing and cost more memory and longer locks. Start small, and stop where it no longer gets faster.

## Finding the next chunk

```sql
SELECT id
FROM product
WHERE id > #{lastId}
ORDER BY id
LIMIT #{size}
```

`OFFSET` gets slower as you go. To start at number 290,000, the database counts 290,000 rows and throws them away. Remember the last id and read from there, and the end is as fast as the beginning. If the job stops halfway, you can also continue from that id.

## Rules for filling the gaps

```java
static List<Long> pick(Long productId, List<Long> related, List<Long> popular) {
    return Stream.concat(related.stream(), popular.stream())
            .filter(id -> !id.equals(productId))
            .distinct()
            .limit(5)
            .toList();
}
```

It is short, but it contains decisions.

- A product never recommends itself.
- If a product is in both lists, it appears once.
- Popular products are read once, when the job starts.
- Products that are sold out or discontinued are removed from both lists first.

Fetch more than five popular products. After removing the product itself and repeats, five may not be enough.

## What do people see while it runs?

Delete everything and rebuild, and there are no recommendations for ten seconds. If you delete and insert each chunk in one transaction, users see either the old ones or the new ones. If everything must change at the same moment, build a new table and swap the names.

## If it is still too slow

Now it is time to think about threads. Split the range of ids and process four parts at once. That uses four connections, so check that nothing else slows down meanwhile. If a job that runs once a day finishes in ten seconds, stopping here is a good decision too.
