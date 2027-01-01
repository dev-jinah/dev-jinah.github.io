---
title: "Moving complex queries to Querydsl"
description: "Optional search conditions, counts by type, and finding things with no records. What gets easier, and what is better left as SQL."
category: java-spring
date: 2021-01-01
updated: 2027-01-01
period: half
---

You are building a screen with five search conditions, and each should apply only when it is filled in. Build the query as a string and you are soon worrying about where the `AND` goes. Misspell a column and you find out only when it runs.

Querydsl lets you write queries as Java code. It generates classes such as `QProduct` from your entities, so a wrong column name fails at compile time.

## Conditions that apply only when present

```java
public List<Product> search(ProductSearch cond) {
    return queryFactory
            .selectFrom(product)
            .where(
                    nameContains(cond.name()),
                    categoryEq(cond.categoryId())
            )
            .orderBy(product.id.desc())
            .limit(50)
            .fetch();
}

private BooleanExpression nameContains(String name) {
    return hasText(name) ? product.name.contains(name) : null;
}

private BooleanExpression categoryEq(Long categoryId) {
    return categoryId != null ? product.category.id.eq(categoryId) : null;
}
```

A null passed to `where` is ignored. With one small method per condition, the query reads like a sentence and the conditions can be reused.

That convenience needs some care. If every condition is null, you select everything. Put a limit on lists, and refuse to run an update or delete that has no condition at all.

## Counting by type

```java
NumberExpression<Long> soldOut = new CaseBuilder()
        .when(product.stock.eq(0)).then(1L)
        .otherwise(0L)
        .sum();

List<CategoryStock> result = queryFactory
        .select(Projections.constructor(CategoryStock.class,
                product.category.id,
                product.count(),
                soldOut))
        .from(product)
        .groupBy(product.category.id)
        .fetch();
```

`CASE WHEN` works too. For counting, adding 1 or 0 is the easiest to read. If you would rather use `count`, the other case must be null and not 0. `count` counts everything that is not null, and that includes zeros.

Map the result straight to a DTO. If a `Tuple` travels up to the service, other layers have to know about Querydsl too.

## Finding things with no records

Products that have never been sold can be found with `notExists`.

```java
.where(JPAExpressions
        .selectOne()
        .from(orderItem)
        .where(orderItem.product.eq(product))
        .notExists())
```

With `notIn`, a single null in the list makes the whole result disappear.

## Allow only known sort columns

Do not pass a column name from the browser straight into the sort. There is a published vulnerability, [CVE-2024-49203](https://nvd.nist.gov/vuln/detail/CVE-2024-49203): user input given to `PathBuilder` and used in `orderBy` can inject into the query.

```java
private static final Map<String, ComparableExpressionBase<?>> SORTS = Map.of(
        "name", product.name,
        "price", product.price
);

ComparableExpressionBase<?> sort = SORTS.getOrDefault(cond.sort(), product.id);
```

Decide which names are allowed and choose only from those.

## If you are starting today

The original Querydsl has had no release after 5.1.0. The vulnerability above was fixed in versions 5.6.1 and 6.10.1 of the fork maintained under OpenFeign. For a new project, look at `io.github.openfeign.querydsl`. If you already use Querydsl, first check where sort values sent by users end up.

When you change an entity and the build cannot find a `Q` class, the generated code is often out of date. Clean and build again. Do not commit the generated code to Git.

## Queries better left as SQL

- Reports that join many tables and use window functions
- Queries that use features of one particular database
- Queries you have tuned while reading the execution plan

If it is just as long and hard to read in Java, you have gained nothing. Use Querydsl for searches whose conditions keep changing, and MyBatis or native SQL for large queries with a fixed shape. Either way, read the SQL that actually runs at least once.
