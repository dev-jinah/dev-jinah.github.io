---
title: "Designing a system that charges first and settles later"
description: "What I learned about status values, idempotency and balance checks from analysing a prepaid settlement process."
category: batch-messaging
date: 2026-07-27
featured: true
origin: ["https://velog.io/@jahappy/%EC%84%A0%EC%B0%A8%EA%B0%90%EC%82%AC%ED%9B%84%EC%A0%95%EC%82%B0-%EC%8B%9C%EC%8A%A4%ED%85%9C%EC%9D%84-%EB%B6%84%EC%84%9D%ED%95%98%EB%A9%B0-%ED%99%95%EC%9D%B8%ED%95%9C-%EC%84%A4%EA%B3%84-%ED%8F%AC%EC%9D%B8%ED%8A%B8"]
---

When a system sends messages or processes work in bulk, the final result is often not known right away. A request can be accepted and still fail later in an external system, or switch to another channel.

One way to handle this is to deduct the estimated cost when the request is made, then adjust it once the real result is known. This post collects what I noticed while analysing an existing settlement process.

## Why charge first?

Suppose you send messages in bulk. At that moment you do not know:

- how many will be delivered
- how many will fail because of a wrong number or a blocked sender
- whether a fallback channel will succeed
- the final unit price, if it depends on statistics from the channel

So you deduct the cost of everything requested, and settle later.

```text
deduct the estimate
→ count real successes and failures
→ refund the failures
→ charge for successful fallbacks
→ correct any price difference
→ settlement complete
```

The request stays fast, and the amount is still correct in the end.

## The five steps

### 1. Deduct the estimate

Store the unit price used at this point. Contract prices change, and settlement must use the price that applied **when the request was made**.

### 2. Count the results

Do not treat the count as final just because logs exist. Check that the numbers add up.

```text
requested = succeeded + failed
original failures = fallback succeeded + fallback failed
```

If they do not match, some logs may not have arrived yet. Check again on the next run.

### 3. Refund the failures

```text
refund = failed count × unit price applied to those items
```

The deduction and the refund must use the same price basis. If a discount or an extra fee was included in one but not the other, the amounts will not match.

### 4. Charge for fallbacks

If a message failed and a text message was delivered in its place, that cost is charged. Do this after the refund is complete, or the balance will be hard to explain in between.

### 5. Correct the price

Some channels charge different prices depending on the type of recipient, which you only learn afterwards. You can deduct at the higher price first and refund the difference when the statistics arrive. They can be late or incomplete, so retry for a while before treating it as a failure.

## Status values need one meaning each

Trouble starts when one value carries two meanings. For example, the same flag might mean "no refund needed" and "waiting for a separate settlement." You then need other columns to understand it.

It is clearer to keep a status for each step.

| Step | Example values |
| --- | --- |
| Result count | waiting, done, corrected, failed |
| Refund | not needed, waiting, done, failed |
| Extra charge | not needed, waiting, done, failed |
| External statistics | waiting, collected, mismatch |
| Reprocessing | retry, manual check, corrected |

The name alone should tell you where the item is and what comes next.

## Never settle the same item twice

A batch may run on several instances or restart after an error. If the same refund runs twice, real money is lost.

Checking the history first is not enough, because two processes can check at the same time.

```text
process A: no refund found
process B: no refund found
process A: refunds
process B: refunds
```

Three things work together here.

- **Row lock:** lock the row, then check the status and history again while holding the lock.
- **Unique settlement key:** combine the run ID, settlement type and version, and let a unique constraint in the database reject a second row.
- **Idempotency:** running the job again must leave the same result as running it once.

## Keep transactions short

One settlement may write a history row, change a charge record, change the account balance and update a status. These must all succeed or all roll back.

External calls and long counting work do not belong in that transaction, because they keep rows locked.

```text
collect statistics and calculate (no transaction)

short transaction
→ check the status again
→ apply the amount
→ commit
```

## The balance must always match the ledger

Settlement systems usually keep a total balance per account and a remaining amount per charge. They must always agree.

```text
account balance = sum of the remaining amount of each charge
```

Checking this before and after each change reveals partial updates, duplicate refunds and wrong allocations early. If the two numbers differ, stop settling that account and find out why. Writing a log line and carrying on makes it worse.

## Rounding is a business rule

These two calculations can give different answers.

```text
round the unit price, then multiply by the quantity
multiply first, then round the total
```

If the deduction rounds one way and the refund another, small differences add up. Decide the number of decimals, the rounding mode and when to round, and keep the calculation in one shared module.

## Use status, not dates, to find unfinished work

Batch queries often look at only the last few days. An item delayed beyond that window by an outage may never be picked up again.

Use the date to keep the query fast, and the status to decide what still needs work.

## Corrections must leave a trace

Sometimes the numbers never match, and the item has to be closed by a correction job. Record what did not match, the values before and after, the rule applied, the time, and whether it was automatic or manual. A correction should never change data silently.

## What to monitor

- items waiting to be counted, and items that do not add up
- refunds and extra charges that succeeded or failed
- mismatches with external statistics
- corrections and retries
- accounts whose balance does not match the ledger

When a balance check fails, log the values used in the calculation. An error message alone makes the cause very hard to find.

## Two rules to start from

If I had to design a settlement process from scratch, I would begin with these.

> The account balance always equals the sum of the detailed ledger.

> The same item is never settled twice, whatever happens.

Status, transactions, idempotency and monitoring all follow from them.
