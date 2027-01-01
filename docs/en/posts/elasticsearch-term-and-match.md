---
title: "The log is there, but search cannot find it: term and match"
description: "Elasticsearch changes text when it stores it. Understanding term and match, and writing better log queries."
category: database
date: 2022-07-01
updated: 2027-01-01
period: half
---

The logs clearly contain `Order API`. Yet a `term` query for `Order API` finds nothing. If you think of it as `=` in SQL, the result makes no sense.

## Text is split when it is stored

A `text` field goes through analysis when it is saved. The default analyser makes it lower case and splits it into words.

```text
"Order API" → order, api
```

`term` compares your input as it is. Only `order` and `api` were stored, so `Order API` does not exist. `match` splits your input in the same way before comparing, so it finds the log.

| | Splits your input? | Use it on | Examples |
| --- | --- | --- | --- |
| `term` | No | `keyword`, numbers, dates | Status, codes, service names |
| `match` | Yes | `text` | Messages, articles |

## The .keyword at the end

With the default settings, a string creates two fields. `service` is the split text, and `service.keyword` is the original value. Use `keyword` for exact matches, sorting and grouping.

By default, values longer than 256 characters are not stored in `keyword`. If you cannot find a long URL, this may be why.

## Separate conditions from search

```json
GET logs-*/_search
{
  "query": {
    "bool": {
      "filter": [
        { "term":  { "service.keyword": "Order API" } },
        { "range": { "@timestamp": { "gte": "now-1h" } } }
      ],
      "must": [
        { "match": { "message": "payment timeout" } }
      ]
    }
  }
}
```

- `filter` only asks whether something matches. It calculates no score, so it is fast and can be cached.
- `must` also scores how well it matches.

When searching logs, put the period, service and level in `filter`. Always include a period. Without it, you search months of data.

By default, `match` needs only **one** of the words. A search for `payment timeout` also returns logs with just `payment`. Use `"operator": "and"` if both must appear, or `match_phrase` if the order matters too.

## The latest entry in each group

Sometimes you want only the most recent log for each order. In SQL you would join back to the maximum of each group. Here, `collapse` is simpler.

```json
GET logs-*/_search
{
  "collapse": { "field": "orderId.keyword" },
  "sort": [ { "@timestamp": "desc" } ],
  "size": 100
}
```

Only the first entry for each order number remains. Note that the total in the result is the count before grouping.

## See for yourself

To see how text is split, send it to `_analyze`. To see the type of a field, look at `_mapping`. Checking these two first usually explains the problem before you start trying different queries.

With the default analyser, Korean words are stored with their particles attached, so a search for the bare noun misses them. Use the nori analyser for Korean.
