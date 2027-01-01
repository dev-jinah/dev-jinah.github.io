---
title: "An empty API request in a batch job, and the data mismatch it caused"
description: "One equals sign in a loop condition left an external API and our own records out of step."
category: batch-messaging
date: 2026-07-30
featured: true
origin: ["https://velog.io/@jahappy/%EB%B0%B0%EC%B9%98-%EC%B2%98%EB%A6%AC%EC%97%90%EC%84%9C-%EB%B0%9C%EC%83%9D%ED%95%9C-%EB%B9%88-API-%EC%9A%94%EC%B2%AD%EA%B3%BC-%EB%8D%B0%EC%9D%B4%ED%84%B0-%EC%A0%95%ED%95%A9%EC%84%B1-%EB%AC%B8%EC%A0%9C"]
---

When sending a lot of data to an external API, it is common to split it into fixed-size batches and send them one by one.

The logic looks simple. But if the loop condition is slightly wrong, it can send one more request with no data after everything has been processed.

This post covers how that happened to us and how I protected our records from getting out of step with the external system.

## The problem

We split the data into batches to stay within the API's request limit.

When the total did not divide evenly by the batch size, everything worked. The last batch held the remaining items and the loop ended.

When the total was an exact multiple of the batch size, the loop ran once more after all the data had been sent. The start and end index were the same, so it produced an empty list.

```java
List<Request> batch = requests.subList(startIndex, endIndex);
```

`subList()` does not throw when both indexes are equal. It returns a valid empty list, so the code carried on and sent an empty request.

## Why an empty request mattered

The external API rejected the empty request with an error. Our application treated that as a failure of the whole job, threw an exception, and rolled back its database transaction.

The valid requests sent before it had already been processed.

```text
valid data sent
→ external system finishes processing
→ empty request sent
→ external API returns an error
→ our application throws an exception
→ our transaction rolls back
```

Rolling back our database does not undo work in an external system. The result was this mismatch:

```text
external system: done
our system:      no record of it
```

## The cause

The loop condition allowed one extra pass.

```java
while (currentIndex <= totalSize) {
    // build a batch and call the API
}
```

Once all items are processed, `currentIndex` equals `totalSize`. The condition is still true, so the loop runs again with nothing to send.

## The fix

I did not stop at changing the operator. I added checks at several levels.

### End the loop at the right time

```java
while (currentIndex < totalSize) {
    int endIndex = Math.min(currentIndex + batchSize, totalSize);
    List<Request> batch = requests.subList(currentIndex, endIndex);

    processBatch(batch);

    currentIndex = endIndex;
}
```

### Guard against an empty batch

```java
if (batch == null || batch.isEmpty()) {
    break;
}
```

With a correct condition this should never happen. I kept it because someone may change the loop later, and an external call is expensive to get wrong.

### Check again just before the call

```java
public void callExternalApi(List<Request> requests) {
    if (requests == null || requests.isEmpty()) {
        return;
    }
    externalApiClient.send(requests);
}
```

Another part of the code may reuse this method, so it validates its own input.

## Test the boundaries

If the batch size is `N`, these are the cases worth testing.

| Items | What it checks |
| --- | --- |
| 0 | The API is not called |
| 1 | The smallest input works |
| N-1 | Just below the batch size |
| N | No extra call on an exact multiple |
| N+1 | Moves on to a second batch |
| 2N | No empty call after several batches |
| 2N+1 | The last partial batch is sent |

`N` and `2N` are the ones that reveal this bug. Random test sizes will probably miss it.

## What I learned

**An empty collection is not an error.** Most code accepts an empty list without complaint. No exception does not mean the data is right.

**A rollback does not undo an API call.** When a job calls an external system and also saves its own records, plan for these:

- preventing duplicate requests
- a unique ID for each request
- idempotent retries
- success outside followed by a failure inside
- a way to reconcile both sides
- tracking partial success

**Code at the edge should check its own input.** If a method talks to another system, it should stop an invalid request before it leaves.
