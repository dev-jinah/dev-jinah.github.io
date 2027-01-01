---
title: "Searching for % returns everything"
description: "Two places to check when special characters break a search: encoding in the URL, and wildcards in LIKE."
category: database
date: 2023-07-01
updated: 2027-01-01
period: half
---

Type `%` in the search box and every product appears. Type `&` and the rest of the keyword disappears. They look alike, but the causes are different. Follow the value along its path.

```text
input → URL → value received by the server → SQL
        (1)                                  (2)
```

## 1. Cut off in the URL

In an address, `&` starts the next parameter, `#` points to a place on the page and `%` begins an encoded character. If you join strings by hand, the meaning changes.

```js
const params = new URLSearchParams({ keyword, page: '1' })
await fetch(`/api/products?${params}`)
```

`URLSearchParams` takes care of it. The server framework has already decoded the value once. Decode it again and you get a [double encoding problem](./url-double-encoding).

Print the value the server received, and you will know which side to look at. If it arrived as typed, go to the next step.

## 2. LIKE reads it as a symbol

In `LIKE`, `%` means any characters and `_` means any single character. Searching for `100%` returns everything containing `100`. The underscore is easier to miss: a search for `a_b` also finds `axb`.

```java
static String escapeLike(String keyword) {
    return keyword
            .replace("!", "!!")
            .replace("%", "!%")
            .replace("_", "!_");
}
```

```sql
SELECT id, name
  FROM product
 WHERE name LIKE CONCAT('%', ?, '%') ESCAPE '!'
```

Replace `!` first. In the other order, the `!` you just added would be doubled.

`Containing` in Spring Data and `contains` in Querydsl do this for you. When you write `like` yourself, it is your job.

## Binding is not enough

Binding a value with `?` prevents SQL injection. But `%` is a perfectly valid value, so it still works as a wildcard. Binding and escaping solve different problems, and you need both.

Do not build SQL by doubling single quotes and joining strings. One missed place is enough to break it.

## The type of search affects speed

| Search | Condition | Index |
| --- | --- | --- |
| Exact | `= ?` | Used |
| Starts with | `LIKE 'abc%'` | Used |
| Ends with, contains | `LIKE '%abc%'` | Usually not |

With a lot of data, make "starts with" the default. Let users choose "contains", or use full-text search.

## Values to test with

`%`, `_`, `&`, `#`, `+`, `'`, `\`, a space, Korean text and an emoji. Trying these ten will reveal most of the gaps in a search feature.
