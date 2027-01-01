---
title: "Why is my response header sent twice? addHeader and setHeader"
description: "A request ID header appeared twice, but only on errors. Following the reason leads to a better filter."
category: java-spring
date: 2024-01-01
updated: 2027-01-01
period: half
---

If every request has its own ID, you can follow it through the logs of several servers. But sometimes the response looks like this.

```text
HTTP/1.1 500
X-Request-Id: 7f3a2c10
X-Request-Id: 7f3a2c10
```

## Two methods with similar names

- `addHeader` adds another one, even if the name already exists.
- `setHeader` replaces whatever was there.

For a header that may appear more than once, such as `Set-Cookie`, `addHeader` is right. A request ID should appear once, so use `setHeader`.

## Why only on errors?

When an exception is not handled in Spring MVC, the servlet container sends the request to `/error` for a second pass. The interceptor's `preHandle` runs again. That is one header for a normal response and two for an error.

If a proxy in front adds the same header, you can get a duplicate that way too. Decide on one place to create it.

## A filter that handles it

```java
@Component
public class RequestIdFilter extends OncePerRequestFilter {

    private static final String HEADER = "X-Request-Id";
    private static final Pattern SAFE = Pattern.compile("[A-Za-z0-9-]{8,64}");

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                    FilterChain chain) throws ServletException, IOException {
        String id = request.getHeader(HEADER);
        if (id == null || !SAFE.matcher(id).matches()) {
            id = UUID.randomUUID().toString();
        }
        response.setHeader(HEADER, id);
        MDC.put("requestId", id);
        try {
            chain.doFilter(request, response);
        } finally {
            MDC.remove("requestId");
        }
    }
}
```

- **Do not trust the incoming value.** Without a check on length and characters, someone could slip odd lines into your logs.
- **Always clear the MDC.** Threads are reused, so a leftover ID will appear in the next request's logs.
- The MDC does not follow work to another thread. You have to pass it on yourself.

## Testing

Checking only normal responses will miss this. Keep a test endpoint that throws an exception, and check that the header appears exactly once. An error response is when you need the request ID most.
