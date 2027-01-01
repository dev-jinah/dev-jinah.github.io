---
title: "It returned 200, but it failed: handling GraphQL errors"
description: "GraphQL can answer 200 even when part of a request failed. What has to change in the browser, the server and your monitoring."
category: java-spring
date: 2020-07-01
updated: 2027-01-01
period: half
---

If you are used to REST, you look at the status code first. 200 is success and 500 is failure. It is natural to write your first GraphQL code in the same way.

```js
const result = await graphqlRequest(query)
const users = result.data.data.users

if (users.length < 1) showNoData()
```

Code in my 2020 notes looks like this. When the server fails, `data` is null and the screen shows `Cannot read properties of null`. The real reason is in the response, and nobody reads it.

## A request can half succeed

One GraphQL request asks for several things. The user may be found while the order service does not answer.

```json
{
  "data": { "user": { "name": "Kim", "orders": null } },
  "errors": [
    {
      "message": "Orders are temporarily unavailable",
      "path": ["user", "orders"],
      "extensions": { "code": "UPSTREAM_TIMEOUT" }
    }
  ]
}
```

Is that a success or a failure? HTTP has no status code for "partly." So if there is `data`, the answer is 200 even with errors in it.

[The current specification](https://graphql.github.io/graphql-over-http/draft/) has a response type called `application/graphql-response+json`. With it, a server can answer 4xx or 5xx when a request could not run at all. A partial failure is still 200, so you always need code that reads `errors`.

## In the browser: check in one place

```js
export class GraphQLRequestError extends Error {
  constructor(errors, data) {
    super(errors[0].message)
    this.errors = errors
    this.data = data
    this.code = errors[0].extensions?.code
  }
}

export const request = async (query, variables) => {
  const res = await http.post('/graphql', { query, variables })
  const { data, errors } = res.data

  if (errors?.length) throw new GraphQLRequestError(errors, data)
  return data
}
```

Check `errors` in the one function that sends requests. Leave it to each screen, and some screen will forget.

Throw by default. A screen that can show partial results takes the `data` from the error. Do it the other way round and you cannot tell "no orders" from "could not read orders," and you end up telling people they have none.

## On the server: give a reason as a code

```java
@Component
public class ApiExceptionResolver extends DataFetcherExceptionResolverAdapter {

    @Override
    protected GraphQLError resolveToSingleError(
            Throwable ex, DataFetchingEnvironment env) {
        if (ex instanceof OrderNotFoundException) {
            return GraphqlErrorBuilder.newError(env)
                    .errorType(ErrorType.NOT_FOUND)
                    .message("Order not found")
                    .extensions(Map.of("code", "ORDER_NOT_FOUND"))
                    .build();
        }
        return null;
    }
}
```

Spring for GraphQL turns an exception you did not handle into `INTERNAL_ERROR` and hides the details. That is a safe default. Choose only the errors that users need to know about, and send those with a code.

Never compare the text of `message` in the browser. Wording changes and gets translated. Branch on `code`.

Deciding which fields may be null is part of error design too. When a required field fails, the null moves up and takes the parent with it. If a field can fail on its own, allow null, so that a broken order list does not cost you the whole user.

## In monitoring: counting 200s misses outages

The order service can be down while your success rate says 100%, because the servers in front count only status codes.

- Count responses that contain `errors` separately.
- Split the numbers by operation name. Every address is `/graphql`, so addresses tell you nothing.
- Requests are easier to trace if you refuse those without a name.

## Decide these as well

Being able to ask for anything in one request includes questions that exhaust the server. Limit depth and cost. Prepare a way to read related items together and not one by one. In Spring that is `@BatchMapping`.

GraphQL fits services where each screen needs different data and the screens change often. With a few screens that are deployed together with the server, REST is easier to run. First ask whether you gain enough to rebuild error handling, caching and monitoring.
