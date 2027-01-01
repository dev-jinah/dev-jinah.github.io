---
title: "Why MyBatis returned the old value after an update"
description: "The row had changed, but the same session kept reading its local cache. Why I fixed it with flushCache on one query."
category: java-spring
date: 2026-03-13
origin: ["https://velog.io/@jahappy/MyBatis%EC%97%90%EC%84%9C-update-%ED%96%88%EB%8A%94%EB%8D%B0-select-%EA%B2%B0%EA%B3%BC%EA%B0%80-%EC%95%88-%EB%B0%94%EB%80%8C%EB%8A%94-%EC%9D%B4%EC%9C%A0-Local-Cache-%EC%9D%B4%EC%8A%88-%ED%95%B4%EA%B2%B0"]
---

I ran into a confusing problem with MyBatis. An `update` had clearly worked, because the new value was in the database. But when the Java code ran the `select` again, it still got the old value.

I suspected the transaction, the commit, the query and even replication. The real cause was the MyBatis local cache.

## The problem

The code looked roughly like this.

```java
for (...) {
    mapper.selectData(param);
}

// another part of the system updates the row
mapper.updateData(param);

for (...) {
    mapper.selectData(param);
}
```

The second loop returned the value from before the update.

One detail matters here. The update did not run in the same `SqlSession`. An `insert`, `update` or `delete` in the same session clears its local cache, so you would not see this problem. It appears when the row is changed somewhere else, such as a `REQUIRES_NEW` transaction, another thread or another server.

## The cause

MyBatis keeps a first-level cache for each `SqlSession`. If the same query runs twice in one session, the second call returns the cached result without going to the database.

```text
1. select runs
   → reads the database
   → stores the result in the session cache

2. another session updates the row

3. the same select runs again in the first session
   → does not read the database
   → returns the cached, outdated result
```

The cache exists for performance. Without it, calling `selectUser(1)` three times means three trips to the database. With it, there is only one.

## Three ways to fix it

### 1. Clear the cache by hand

```java
sqlSession.clearCache();
```

### 2. Limit the cache to a single statement

```xml
<settings>
    <setting name="localCacheScope" value="STATEMENT"/>
</settings>
```

This changes the behaviour of every query.

### 3. Flush the cache for one query

```xml
<select id="selectExample"
        parameterType="map"
        resultType="Example"
        flushCache="true">

    SELECT *
    FROM example_table
    WHERE id = #{id}

</select>
```

Each time this `select` runs, MyBatis clears the local cache, and the second-level cache of the namespace if you use one. It then reads the database again.

## Why I chose the third option

Our service repeats the same queries a lot, so the cache was useful and I did not want to turn it off everywhere. Only one query needed fresh data while another process was changing it. Setting `flushCache="true"` there fixed the problem and left the rest alone.

## Checklist

If a `select` does not show your update, check these first.

- Is the same query running more than once in one `SqlSession`?
- Was the row changed in a different session?
- Does the value change after you clear the local cache?
