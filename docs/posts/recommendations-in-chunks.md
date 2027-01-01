---
title: "상품 30만 개의 추천을 10초에 만들기"
description: "한 건씩 처리하던 배치를 묶음으로 바꿨을 때의 차이를 재 봤다. 스레드를 늘리기 전에 데이터베이스와 몇 번 주고받는지부터 센다."
category: batch-messaging
date: 2025-07-01
updated: 2027-01-01
period: half
---

상품마다 함께 보여 줄 추천 상품 다섯 개를 미리 만들어 두려고 한다. 연관 상품이 있으면 그것을 쓰고, 모자라면 인기 상품으로 채운다. 상품은 30만 개다.

가장 먼저 떠오르는 코드는 이렇다.

```java
for (Long productId : productIds) {                       // 300,000번
    List<Long> related = relatedMapper.findTop5(productId);
    List<Long> items = fillWithPopular(related, popularMapper.findTop20());
    items.forEach(item -> recommendMapper.insert(productId, item));
}
```

맞는 코드다. 상품이 백 개라면 이대로 써도 된다.

## 몇 번 주고받는지 센다

상품 하나에 조회 한 번, 저장 다섯 번, 커밋 한 번이면 일곱 번이다. 30만 개면 210만 번이다. 데이터베이스까지 한 번 다녀오는 데 1ms가 걸린다면 기다리는 시간만 35분이다. 계산은 거의 하지 않는다.

이 숫자를 줄이지 않고 스레드를 늘리면 210만 번을 여러 명이 나눠 할 뿐이다. 데이터베이스가 받는 양은 그대로다.

## 묶음으로 바꾼다

```java
List<Long> popular = popularMapper.findTop20();
long lastId = 0;

while (true) {
    List<Long> ids = productMapper.findIdsAfter(lastId, 5_000);
    if (ids.isEmpty()) break;

    Map<Long, List<Long>> related = relatedMapper
            .findByProductIds(ids).stream()
            .collect(groupingBy(Related::productId,
                     mapping(Related::relatedId, toList())));

    List<Recommend> rows = ids.stream()
            .flatMap(id -> recommend(id, related.getOrDefault(id, List.of()), popular))
            .toList();

    recommendWriter.replace(ids, rows); // 한 묶음이 한 트랜잭션
    lastId = ids.getLast();
}
```

5,000개씩 읽고, 연관 상품을 한 번에 가져와 메모리에서 나누고, 한꺼번에 저장한다.

같은 컴퓨터에 데이터베이스를 두고 재 봤다. 상품 30만 개, 연관 상품 54만 건이다.

| 방법 | 걸린 시간 |
|---|---|
| 한 건씩 | 약 3분 (5,000개를 재서 환산) |
| 1,000개씩 | 9~11초 |
| 5,000개씩 | 9~10초 |

네트워크를 거치지 않아서 한 건씩 처리하는 쪽에 유리한 조건인데도 열일곱 배쯤 차이가 난다. 데이터베이스가 다른 서버에 있으면 차이는 더 벌어진다.

1,000개와 5,000개는 거의 같다. 묶음을 더 키워도 얻는 것이 없고, 메모리와 잠금 시간만 늘어난다. 작은 쪽에서 시작해 더 빨라지지 않는 지점에서 멈춘다.

## 다음 묶음을 찾는 방법

```sql
SELECT id
FROM product
WHERE id > #{lastId}
ORDER BY id
LIMIT #{size}
```

`OFFSET`을 쓰면 뒤로 갈수록 느려진다. 29만 번째부터 읽으려면 앞의 29만 개를 세고 버려야 한다. 마지막 번호를 기억했다가 그다음부터 읽으면 처음과 끝의 속도가 같다. 중간에 멈췄을 때도 그 번호부터 이어서 할 수 있다.

## 모자랄 때 채우는 규칙

```java
static List<Long> pick(Long productId, List<Long> related, List<Long> popular) {
    return Stream.concat(related.stream(), popular.stream())
            .filter(id -> !id.equals(productId))
            .distinct()
            .limit(5)
            .toList();
}
```

짧지만 정할 것이 들어 있다.

- 자기 자신은 추천하지 않는다.
- 연관 상품과 인기 상품에 같은 것이 있으면 한 번만 나온다.
- 인기 상품은 배치가 시작할 때 한 번만 읽는다.
- 품절이거나 판매가 끝난 상품은 두 목록에서 미리 뺀다.

인기 상품은 다섯 개보다 넉넉히 가져와야 한다. 자기 자신과 겹치는 것을 빼면 모자랄 수 있다.

## 만드는 동안 무엇을 보여 줄까

전체를 지우고 다시 만들면 10초 동안 추천이 비어 보인다. 묶음마다 지우고 넣는 일을 한 트랜잭션으로 묶으면 사용자는 옛 추천이나 새 추천 가운데 하나를 본다. 전체가 한꺼번에 바뀌어야 한다면 새 테이블에 만든 뒤 이름을 바꾼다.

## 그래도 느리면

스레드는 이제 생각할 차례다. 번호의 범위를 나눠 네 곳에서 동시에 처리한다. 커넥션도 네 개 쓰고, 같은 시간에 다른 서비스가 느려지지 않는지 본다. 하루 한 번 도는 배치가 10초에 끝난다면 여기서 멈추는 것도 좋은 결정이다.
