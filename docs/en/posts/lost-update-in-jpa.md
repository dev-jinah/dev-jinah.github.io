---
title: "It said \"saved\", but the old value came back"
description: "When two APIs change the same row at once, one change can vanish. Why JPA's default UPDATE makes it likely, and how @Version stops it."
category: java-spring
date: 2023-07-01
updated: 2027-01-01
period: half
---

One person renames a product while another changes its price. Both see a success message. Then the name goes back to what it was.

```text
A: reads (name=mug, price=10,000)
B: reads (name=mug, price=10,000)
A: saves name=glass
B: saves price=12,000 → and writes name=mug again
```

There is no error and the log is clean, so you often hear about it as "saving doesn't work".

## But B never touched the name

By default, JPA puts every column in the UPDATE, even if only one field changed.

```sql
update product set name=?, price=? where id=?
```

The old name that B had read is saved as well. It gets worse if the code deletes and re-inserts child rows each time. You may even get an exception for updating a row that is already gone.

## Option 1: change only that column

```java
@Modifying(flushAutomatically = true, clearAutomatically = true)
@Query("update versioned Product p set p.price = :price where p.id = :id")
int changePrice(@Param("id") Long id, @Param("price") int price);
```

If an API changes the price, the clearest thing is to save only the price. You can also add `@DynamicUpdate` to the entity, but then the code no longer tells you which columns will be sent.

## Option 2: check a version

```java
@Entity
public class Product {

    @Id
    private Long id;

    private String name;
    private int price;

    @Version
    private long version;
}
```

The update now includes `where id = ? and version = ?`. If someone changed the row in the meantime, no row matches and you get an `OptimisticLockException`. This also catches two people changing **the same field**.

For an edit form, send the version to the browser and get it back on save. If the server reads the row again just before saving, it misses everything that happened while the form was open.

## When there is a conflict

- **A person made the change:** return 409 and say that someone else edited it first. Keep what they typed.
- **A system made the change:** read it again and apply the change. Limit the number of retries, then record a failure.

These exceptions are a normal part of life, so they do not need an ERROR alert every time. Alert when the retries fail too.

## Reproducing it

The timing makes it hard to reproduce by hand. In a test, read the row twice, save the first copy, then save the second. It fails every time. After the fix, check that the second save is rejected.
