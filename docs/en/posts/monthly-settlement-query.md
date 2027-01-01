---
title: "Designing a query for a monthly settlement report"
description: "The hard part was agreeing on the rules. Writing the SQL came after."
category: database
date: 2026-02-05
origin: ["https://velog.io/@jahappy/%EC%9B%94%EB%B3%84-%EB%8C%80%ED%96%89%EC%82%AC-%EC%A0%95%EC%82%B0-%EB%A6%AC%ED%8F%AC%ED%8A%B8-%EC%A1%B0%ED%9A%8C-%EC%BF%BC%EB%A6%AC-%EC%84%A4%EA%B3%84-%EA%B8%B0%EB%A1%9D"]
---

Sometimes the difficult part of a query is deciding what it should count.

Every month we needed a settlement report for the agencies we worked with. This is how I turned the business rules into a query. The actual SQL and table names are left out for security reasons.

## What the report needed

- Results for each agency and each of its advertisers
- The number of messages sent and the amount charged
- A split between notification messages and advertising messages

A simple sum was not enough. The numbers depended on whether the message was delivered, the type of campaign, and whether it was sent through a fallback channel.

## Writing down the rules first

**Period.** One calendar month. Only runs that had finished and had at least one delivered message.

**Grouping.** By agency, then by advertiser account.

**Message type.** Notification messages were easy to identify, because they used a registered template. Advertising messages were everything else, including fallbacks sent when a notification failed. No single column said "advertising," so it had to be defined by combining several conditions.

## Design decisions

### Count what happened, not what was requested

I used the execution history as the base table. Reservations and requests show intent. A settlement needs to reflect what was actually sent.

### Keep quantity and amount apart

The quantity was a plain sum of delivered messages. The amount depended on the price for each campaign type and on whether a fallback was used, so it needed `CASE` expressions. Calculating the two separately made each one easier to check.

### Split the message types early

Notification and advertising messages were separated at the aggregation step. Splitting them later would have made it harder to explain where a number came from.

### Make it reusable

The period appears in one place. For a new month, only the dates change, and the output goes straight into the spreadsheet.

## The result

The report now shows the total count and amount, along with the same figures for notification and advertising messages. The operations and finance teams can check the numbers against the same rules, and we can reproduce them if a question comes up later.

## Looking back

A settlement query puts business rules into code. If the rules are vague, people will not trust the numbers even when they are correct. Once the rules are clear, there is much less to argue about.
