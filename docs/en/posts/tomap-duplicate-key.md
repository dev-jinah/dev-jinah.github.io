---
title: "Why Collectors.toMap() throws \"Duplicate key\""
description: "Merge, fail with a clear message, or group. Which one is right depends on what a duplicate means."
category: java-spring
date: 2026-01-26
origin: ["https://velog.io/@jahappy/Java-Stream-Collectors.toMap%EC%97%90%EC%84%9C-Duplicate-key-%EC%98%88%EC%99%B8%EA%B0%80-%EB%82%98%EB%8A%94-%EC%9D%B4%EC%9C%A0%EC%99%80-%ED%95%B4%EA%B2%B0%EB%B2%95"]
---

`Collectors.toMap()` is a handy way to turn a list into a map. Then one day the data is slightly different from what you expected, and it fails.

```text
IllegalStateException: Duplicate key ...
```

## The cause

```java
Map<String, Item> map = items.stream()
    .collect(Collectors.toMap(Item::getKey, i -> i));
```

This version assumes that every key is unique. If two items share a key, Java does not know which one to keep, so it throws an exception.

It often passes testing and fails in production, where the data is messier.

## Where duplicates come from

- A database join that returns the same row more than once
- Data merged from an API, a batch and a cache
- Keys that become equal after `trim()` or `toLowerCase()`
- Default values combined with custom ones

## If duplicates are normal, say how to merge them

Keep the first value:

```java
Map<String, Item> map = items.stream()
    .collect(Collectors.toMap(
        Item::getKey,
        i -> i,
        (oldVal, newVal) -> oldVal
    ));
```

Or keep the last one:

```java
        (oldVal, newVal) -> newVal
```

Use the last value when newer data is more accurate. Use the first when the original definition should win.

## If duplicates are a mistake, fail clearly

Merging would hide the problem. Throw an exception that tells you what happened.

```java
Map<String, Item> map = items.stream()
    .collect(Collectors.toMap(
        Item::getKey,
        i -> i,
        (a, b) -> {
            throw new IllegalStateException("Duplicate key detected: " + a.getKey());
        }
    ));
```

## If a key can have several values, group them

```java
Map<String, List<Item>> grouped = items.stream()
    .collect(Collectors.groupingBy(Item::getKey));
```

You can then choose one value from each group by your own rule.

## Finding the duplicates

```java
Map<String, Long> counts = items.stream()
    .collect(Collectors.groupingBy(Item::getKey, Collectors.counting()));

counts.entrySet().stream()
    .filter(e -> e.getValue() > 1)
    .forEach(e -> System.out.println("key=" + e.getKey() + ", count=" + e.getValue()));
```

## Which one to use

| What a duplicate means | Use |
| --- | --- |
| It is expected, and one value is enough | A merge function |
| It should never happen | An exception with a clear message |
| Every value matters | `groupingBy` |

Adding `(a, b) -> a` makes the error go away, which is why it is tempting. Before you do, ask why there are two.
