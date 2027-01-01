---
title: "분명히 있는 로그인데 검색되지 않을 때: term과 match"
description: "Elasticsearch는 저장할 때 글자를 바꾼다. term과 match의 차이를 이해하고 로그 검색 쿼리를 제대로 쓰는 방법."
category: database
date: 2022-07-01
updated: 2027-01-01
period: half
---

로그에 `Order API`가 분명히 있다. 그런데 `term`으로 `Order API`를 찾으면 한 건도 나오지 않는다. SQL의 `=`처럼 생각하면 이해되지 않는 결과다.

## 저장할 때 잘게 나눈다

`text` 타입의 글은 저장할 때 분석 과정을 거친다. 기본 분석기는 소문자로 바꾸고 단어로 나눈다.

```text
"Order API" → order, api
```

`term`은 찾는 말을 그대로 비교한다. 저장된 것은 `order`와 `api`뿐이라 `Order API`는 없다. `match`는 찾는 말도 같은 방식으로 나눈 다음 비교하므로 찾을 수 있다.

| | 찾는 말을 나누나 | 어울리는 필드 | 예 |
| --- | --- | --- | --- |
| `term` | 아니다 | `keyword`, 숫자, 날짜 | 상태, 코드, 서비스 이름 |
| `match` | 그렇다 | `text` | 메시지, 본문 |

## 이름 뒤의 keyword

기본 설정으로 문자열을 넣으면 필드가 두 개 만들어진다. `service`는 나눠진 글이고 `service.keyword`는 원래 값 그대로다. 정확히 일치하는 것을 찾거나, 정렬하거나, 묶을 때는 `keyword`를 쓴다.

기본 `keyword`에는 256자를 넘는 값이 들어가지 않는다. 긴 URL을 찾을 때 안 나온다면 이것을 의심한다.

## 조건과 검색을 나누기

```json
GET logs-*/_search
{
  "query": {
    "bool": {
      "filter": [
        { "term":  { "service.keyword": "Order API" } },
        { "range": { "@timestamp": { "gte": "now-1h" } } }
      ],
      "must": [
        { "match": { "message": "payment timeout" } }
      ]
    }
  }
}
```

- `filter`는 맞는지 아닌지만 본다. 점수를 계산하지 않아 빠르고 결과를 다시 쓸 수 있다.
- `must`는 얼마나 잘 맞는지 점수도 매긴다.

로그를 찾을 때는 기간, 서비스, 레벨을 모두 `filter`에 넣는다. 기간은 꼭 넣는다. 빠뜨리면 몇 달 치를 모두 뒤진다.

`match`는 기본으로 단어가 **하나만** 맞아도 찾는다. `payment timeout`을 넣으면 `payment`만 있는 로그도 나온다. 둘 다 있어야 한다면 `"operator": "and"`를, 순서까지 같아야 한다면 `match_phrase`를 쓴다.

## 묶음마다 마지막 한 건

주문마다 가장 최근 로그만 보고 싶을 때가 있다. SQL이라면 그룹별 최댓값을 다시 조인해야 한다. 여기서는 `collapse`가 간단하다.

```json
GET logs-*/_search
{
  "collapse": { "field": "orderId.keyword" },
  "sort": [ { "@timestamp": "desc" } ],
  "size": 100
}
```

주문 번호마다 정렬했을 때 맨 앞의 한 건만 남는다. 결과에 나오는 전체 개수는 묶기 전 개수라는 점을 조심한다.

## 직접 확인하기

글이 어떻게 나뉘는지 궁금하면 `_analyze`에 넣어 본다. 필드의 타입은 `_mapping`에서 본다. 쿼리를 이리저리 바꿔 보기 전에 이 두 가지를 확인하면 대부분 이유가 보인다.

한글은 기본 분석기로는 조사가 붙은 채로 저장된다. "주문이"로 저장된 글은 "주문"으로 찾을 수 없다. 한글을 제대로 찾으려면 nori 분석기를 쓴다.
