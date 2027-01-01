---
title: "How reliable is reliable enough? Deciding with SLOs and error budgets"
description: "\"Please have no outages\" is not a goal. Once you choose a number, you can answer whether new features or stability should come first."
category: infra
date: 2022-11-20
updated: 2027-01-01
origin: ["https://it1jina.tistory.com/222"]
---

Some people want to ship features quickly, and others want to keep the service stable. Both are right, so the meeting never ends. SRE deals with this by agreeing on a number first.

## 100% is the wrong target

[Google's SRE book](https://sre.google/workbook/implementing-slos/) says that 100% is the wrong target for almost every service. Users' own internet and phones fail more often than that, so they cannot tell 99.999% from 100%. The cost of that small difference is enormous.

And if 100% is the goal, the best decision is never to deploy.

## Three terms

- **SLI**: what you measure. "The share of order requests that succeed within one second."
- **SLO**: the goal you want to keep. "99.9% over 30 days."
- **Error budget**: how much may fail. 100% minus the goal, here 0.1%.

In time, that means:

```text
30 days = 43,200 minutes

99%     432 minutes
99.9%   43.2 minutes
99.95%  21.6 minutes
99.99%  4.3 minutes
```

Each extra nine leaves a tenth of the room. 99.99% is four minutes a month, which is gone while someone is still opening a laptop after the alert. Without automatic recovery, you cannot keep that number.

## What to measure

Server CPU is not a good SLI. At 90% nothing is wrong if users are fine, and at 20% it is an outage if nobody can order. Measure whether users could do what they came to do.

```text
sum(rate(http_server_requests_seconds_count{uri="/api/orders", status!~"5.."}[30d]))
/
sum(rate(http_server_requests_seconds_count{uri="/api/orders"}[30d]))
```

This example gives the success rate of an order API with Spring Boot and Prometheus. It is not always enough.

- A request that never reaches the server leaves no record. Measure in front of it and from outside as well.
- A 200 can still carry a failure.
- Count a success that took too long as a failure, and agree on the limit.

Start with only one or two of the most important paths. Nobody looks at twenty indicators.

## What the budget decides

A number without an action is just another report. Agree in advance.

- While budget remains, deploy and experiment. If a lot is always left, you are being too careful or the goal is too low.
- When it is used up, stop new features and fix the causes. Security fixes are an exception.
- Decide who can say stop.

Without the last one, the rule will not survive a busy day. It works only if the heads of engineering and product both sign it.

## When to wake someone up

Alert on every error and soon nobody reads them. Decide by how fast the budget is being used. For a 99.9% goal:

```text
Failure rate of 1.44% for one hour
14.4 times the allowed 0.1%
14.4 x 1h / 720h = 2% of the 30-day budget
```

That uses 2% of the month's budget in one hour. Google's book gives this as a level for calling a person right away. A slow loss can wait for office hours.

## Starting in a small team

You do not need a dedicated team.

1. Measure the success rate over the past month.
2. Set a goal near that value or slightly below it. People ignore a goal they cannot meet from the first day.
3. Choose one thing to do when the budget runs out.
4. After three months, compare the number with what users complain about, and adjust.

If users are unhappy and the number looks good, you are measuring the wrong thing. You learn that, too, only because you chose a number.
