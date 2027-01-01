---
title: "200인데 실패했다: GraphQL 오류를 다루는 방법"
description: "GraphQL은 일부가 실패해도 200으로 답할 수 있다. 화면, 서버, 모니터링에서 각각 바꿔야 하는 것을 정리했다."
category: java-spring
date: 2020-07-01
updated: 2027-01-01
period: half
---

REST에 익숙하면 상태 코드를 먼저 본다. 200이면 성공이고 500이면 실패다. GraphQL을 처음 붙일 때도 같은 생각으로 코드를 쓰게 된다.

```js
const result = await graphqlRequest(query)
const users = result.data.data.users

if (users.length < 1) showNoData()
```

2020년 필기에 남은 코드도 이런 모양이다. 서버에서 오류가 나면 `data`가 null이 되고 화면에는 `Cannot read properties of null`이 뜬다. 진짜 원인은 응답 안에 있는데 아무도 읽지 않는다.

## 반은 성공할 수 있다

GraphQL은 한 번의 요청으로 여러 가지를 묻는다. 사용자는 찾았는데 주문 서버가 답하지 않을 수 있다.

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

이 응답을 성공이라고 할까, 실패라고 할까? HTTP에는 "반만 성공"을 나타내는 상태 코드가 없다. 그래서 `data`가 있으면 오류가 섞여 있어도 200으로 답한다.

[요즘의 명세](https://graphql.github.io/graphql-over-http/draft/)에는 `application/graphql-response+json`이라는 형식이 있다. 이것을 쓰면 아예 실행하지 못한 요청에는 4xx나 5xx로 답할 수 있다. 그래도 일부만 실패한 경우는 여전히 200이므로 `errors`를 읽는 코드는 꼭 필요하다.

## 화면: 한곳에서 확인한다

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

요청하는 함수 하나에서 `errors`를 확인한다. 화면마다 확인하게 두면 반드시 빠뜨리는 곳이 생긴다.

기본은 오류로 던진다. 일부만 보여 줘도 되는 화면에서는 오류에 담긴 `data`를 꺼내 쓴다. 기본을 반대로 하면 주문이 없는 것과 주문을 읽지 못한 것을 구별하지 못한 채 "주문이 없습니다"라고 보여 주게 된다.

## 서버: 이유를 코드로 알려 준다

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

Spring for GraphQL은 처리하지 않은 예외를 `INTERNAL_ERROR`로 바꾸고 내용을 숨긴다. 안전한 기본값이다. 사용자가 알아야 하는 오류만 골라서 코드와 함께 내려 준다.

화면에서는 `message`의 글자를 비교하지 않는다. 문구는 바뀌고 번역된다. `code`로 나눈다.

어떤 필드를 null로 허용할지도 오류 설계의 일부다. 필수로 정한 필드가 실패하면 null이 위로 올라가 부모까지 사라진다. 주문 목록 하나 때문에 사용자 정보까지 잃지 않으려면 따로 실패할 수 있는 필드는 null을 허용한다.

## 모니터링: 200만 세면 장애를 놓친다

주문 서버가 멈춰도 그래프의 성공률은 100%로 보일 수 있다. 앞단의 서버는 상태 코드만 세기 때문이다.

- `errors`가 있는 응답의 비율을 따로 센다.
- 요청의 이름(operationName)별로 나눠 본다. 주소가 모두 `/graphql`이라서 주소로는 구별되지 않는다.
- 이름 없는 요청은 받지 않기로 정하면 추적하기 쉽다.

## 함께 정할 것

한 요청으로 무엇이든 물을 수 있다는 것은 서버를 힘들게 하는 질문도 할 수 있다는 뜻이다. 깊이와 비용에 제한을 둔다. 목록 안의 항목마다 따로 조회하지 않도록 묶어서 읽는 방법도 준비한다. Spring에서는 `@BatchMapping`을 쓴다.

GraphQL이 잘 맞는 곳은 화면마다 필요한 데이터가 다르고 자주 바뀌는 서비스다. 화면이 몇 개뿐이고 함께 배포한다면 REST가 운영하기 쉽다. 오류, 캐시, 모니터링을 새로 만들 만큼 얻는 것이 있는지 먼저 따져 본다.
