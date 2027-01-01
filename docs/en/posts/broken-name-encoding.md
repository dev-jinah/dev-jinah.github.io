---
title: "Tracking down broken names in message data"
description: "Some names were stored as unreadable characters. How I found them in encrypted data and measured the impact."
category: batch-messaging
date: 2026-03-27
origin: ["https://velog.io/@jahappy/%EB%A9%94%EC%8B%9C%EC%A7%80-%EC%9D%B4%EB%A6%84-%EA%B9%A8%EC%A7%90%EC%9D%B8%EC%BD%94%EB%94%A9-%EC%9D%B4%EC%8A%88-%EB%B6%84%EC%84%9D-%EB%B0%8F-%ED%99%95%EC%9D%B8-%EB%B0%A9%EB%B2%95"]
---

Some customer names in our message data were showing up as broken characters.

It looked like a display problem at first. The logs showed otherwise: the values had been stored that way.

## Getting to the data

Message data was encrypted, so finding a name took three steps: decrypt the column, parse the JSON, and extract the name field.

```sql
SELECT
    JSON_UNQUOTE(
        JSON_EXTRACT(
            FN_DECRYPT(encrypted_body),
            '$.message_variable.name'
        )
    ) AS name
FROM send_log
WHERE status = 'OK'
AND sent_at >= '2026-03-26 17:15:00';
```

Table, column and function names here are examples.

## Finding only the broken ones

A normal name contains Korean or English letters, digits and a few symbols. I searched for names with anything else.

```sql
SELECT *
FROM (
    SELECT
        JSON_UNQUOTE(JSON_EXTRACT(FN_DECRYPT(encrypted_body), '$.message_variable.name')) AS name,
        sent_at
    FROM send_log
    WHERE status = 'OK'
    AND sent_at >= '2026-03-26 17:15:00'
) t
WHERE
    name IS NOT NULL
    AND TRIM(name) <> ''
    AND name REGEXP '[^가-힣a-zA-Z0-9\\s()&·~\\-]';
```

If you have customers from other countries, widen the allowed characters first. Otherwise, perfectly good names will be reported as broken.

## Measuring the impact

Next I grouped the results by advertiser to see whether the problem was limited to a few accounts.

```sql
SELECT
    advertiser_id,
    COUNT(*) AS broken_count
FROM (
    SELECT
        advertiser_id,
        JSON_UNQUOTE(JSON_EXTRACT(FN_DECRYPT(encrypted_body), '$.message_variable.name')) AS name
    FROM send_log
    WHERE status = 'OK'
    AND sent_at >= '2026-03-26 17:15:00'
) t
WHERE
    name IS NOT NULL
    AND TRIM(name) <> ''
    AND name REGEXP '[^가-힣a-zA-Z0-9\\s()&·~\\-]'
GROUP BY advertiser_id
ORDER BY broken_count DESC;
```

## What the data showed

- The broken names were concentrated after a certain time.
- Only some records were affected.
- Good and broken records were mixed together.

That suggested the problem was in one part of the process that creates or handles the data, and not in the whole system.

Broken text can come from any point between input and output. Decrypting, extracting, filtering and then counting helped me narrow it down step by step, before changing any code.
