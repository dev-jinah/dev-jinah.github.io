---
title: "PO-20201005-0001: making readable numbers that never repeat"
description: "I created 500 orders at once by adding 1 to the largest number and got only 174 different numbers. A safe way to do it, and what it costs."
category: database
date: 2020-07-01
updated: 2027-01-01
period: half
---

Contracts and orders carry a number that people can read, such as `PO-20201005-0001`, made of a date and a serial number. It looks easy until several people use it at the same moment.

## Adding 1 to the largest number

```sql
SELECT COALESCE(MAX(no), 0) + 1 FROM purchase_order;
```

I saved 500 orders from ten connections, 50 each. There were only 174 different numbers. All the others were repeats. When two connections read the largest number at the same moment, they create the same next one.

There is another problem: delete the last order, and its number is used again. The number on a document you already sent now belongs to a different order.

## A table that only counts

```sql
CREATE TABLE code_sequence (
    prefix  VARCHAR(20) PRIMARY KEY,
    last_no BIGINT      NOT NULL
);
```

```sql
INSERT INTO code_sequence (prefix, last_no)
VALUES ('PO-20201005', LAST_INSERT_ID(1))
ON DUPLICATE KEY UPDATE last_no = LAST_INSERT_ID(last_no + 1);

SELECT LAST_INSERT_ID();
```

If there is no row for `PO-20201005`, it is created with 1. If there is, 1 is added. Adding and reading happen in a single statement. `LAST_INSERT_ID(value)` is a MariaDB and MySQL feature that remembers the value for this connection only. Even if another connection raises the number in the meantime, yours does not change.

Under the same conditions, this gave every number from 1 to 500 exactly once. A new date means a new prefix, so the next day starts again from 1 without extra work.

## Ask whether gaps are acceptable

There is a choice to make here.

| | In the same transaction as the order | Taken separately, before |
|---|---|---|
| If the order fails | The number is returned | One number is skipped |
| If many save at once | Each waits for the one before | Nobody waits |

"No gaps" is the same as saying "one person at a time." Unless the law requires unbroken numbers for the document, first ask whether a gap matters. Usually it is enough that numbers never repeat.

If you take the number separately, do only that in a short transaction and finish it at once.

## Add the constraint anyway

```sql
ALTER TABLE purchase_order
ADD CONSTRAINT uk_purchase_order_code UNIQUE (code);
```

Migrated data and manual entry may arrive without going through the counter. Let the database have the last word.

## Do not make it the primary key

Keep a separate, meaningless number as the primary key. Numbering rules change. Someone will want another letter or more digits. If it were the primary key, every connected table would have to change too.

- Choose enough digits, and make sure that after 9999 you get five digits and not a cut-off number.
- Decide which time zone the date follows.
- A serial number shown to customers reveals how many orders you get each day. For public numbers, consider making part of it random.
- If the number appears in an address, check permissions, so that nobody can see another order by changing a digit.

One small number contains business rules, concurrency and security. That is why the question "Are gaps all right?" comes before the code.
