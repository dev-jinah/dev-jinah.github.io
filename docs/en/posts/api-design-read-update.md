---
title: "Designing read and update APIs with intent"
description: "The questions I ask myself when an endpoint looks like simple CRUD."
category: java-spring
date: 2026-01-14
origin: ["https://velog.io/@jahappy/%EC%A2%8B%EC%9D%80-API-%EC%84%A4%EA%B3%84%EC%9D%98-%ED%95%9C-%EB%81%97-%EC%A1%B0%ED%9A%8C%EC%99%80-%EC%88%98%EC%A0%95%EC%97%90-%EB%8C%80%ED%95%9C-%EB%8B%A8%EC%83%81"]
---

Today I designed two APIs, one to read data and one to update it. A few years ago I would have checked that the data arrived and moved on. Now I think more about whether the API is clear and how easily it can change.

These are the points I came back to.

## Reading: only what is needed

Returning every column of a table is easy, and risky. It exposes more than it should and ties clients to your database.

- **Fields:** does the client need each of these?
- **Filtering and paging:** will this still work when there is a lot of data?
- **Names and values:** `status: "ACTIVE"` explains itself. `status: 1` does not.

## Updating: no surprises

- **PUT or PATCH:** does the request replace the whole resource, or change part of it?
- **Idempotency:** what happens if the same request arrives twice?
- **Validation:** checking types is not enough. Where do the business rules go?
- **Concurrency:** if two people edit the same record, who wins? Optimistic locking is one answer.

## Thinking about who will use it

I used to stop when the feature worked. Now I picture a teammate using the API, or myself a year later.

- Does the error message explain what to fix?
- Could someone follow the business flow from the API documentation alone?
- Does the response to an update give the client what it needs next?

It is only CRUD on the surface. These details decide whether people enjoy working with it.
