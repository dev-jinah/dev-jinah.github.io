---
title: "Caching product lookups when sending personalised messages"
description: "We asked the product API about the same item for every customer. A cache that lives for one batch fixed it."
category: batch-messaging
date: 2026-01-27
origin: ["https://velog.io/@jahappy/%EA%B0%9C%EC%9D%B8%ED%99%94-%EB%A9%94%EC%8B%9C%EC%A7%80-%EB%B0%9C%EC%86%A1%EC%97%90%EC%84%9C-%EC%83%81%ED%92%88-%EC%A1%B0%ED%9A%8C-%EC%A4%91%EB%B3%B5%EC%9D%84-%EC%A4%84%EC%9D%B8-%EC%BA%90%EC%8B%B1-%EC%A0%84%EB%9E%B5"]
---

When we sent personalised messages, each customer got a recommended product. To fill in the product name, image and link, we called a product API.

Many customers were recommended the same product, and we called the API again for each of them. As the audience grew, this became a performance and stability problem.

## What was going wrong

The process had four steps.

1. Choose a product for each customer.
2. Look up the product details.
3. Put them into the message template.
4. Send the message.

Step 2 ran for every customer, which caused:

- repeated calls for the same product
- a risk of hitting the shop API's rate limit
- delayed or failed messages
- unnecessary network traffic

## The question I asked

Do we need to look up a product again if we already have its details?

Product details rarely change during one batch, and the same request returns the same answer. So within a batch, the result can be reused.

## The solution

- Check the cache by product ID first.
- If the product is there, use it.
- If not, call the API and store the result.
- Throw the cache away when the batch ends.

```java
// Lives for one batch
Map<String, ProductInfo> productCache = new HashMap<>();

public ProductInfo getProductInfo(String productId) {

    if (productCache.containsKey(productId)) {
        return productCache.get(productId);
    }

    ProductInfo productInfo = productApiClient.getProduct(productId);
    productCache.put(productId, productInfo);

    return productInfo;
}
```

If several threads send messages together, use `ConcurrentHashMap` and `computeIfAbsent()`, because `HashMap` is not thread-safe.

## What changed

| | Before | After |
| --- | --- | --- |
| API calls | Once per customer | Once per product |
| Rate limit | Could be exceeded | No longer a concern |
| Failed messages | More likely | Less likely |
| Total time | Longer | Shorter |

## Trade-offs

**Slightly old data is acceptable here.** A product might change while a batch is running. For us, sending the message reliably mattered more.

**The cache is short-lived on purpose.** It exists for one batch, so old data does not carry over to the next one.

**It also reduces our dependence on the API.** Fewer calls mean fewer chances for an outside problem to stop our messages.

It was a small change, but at this volume it made sending noticeably more stable.
