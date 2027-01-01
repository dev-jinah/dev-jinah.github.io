---
title: "Collectors.toMap()에서 Duplicate key 예외가 나는 이유와 해결법"
description: "중복이 정상인지 이상인지에 따라 merge, 실패, groupingBy 가운데 고르는 기준."
category: java-spring
date: 2026-01-26
koOnly: true
origin: ["https://velog.io/@jahappy/Java-Stream-Collectors.toMap%EC%97%90%EC%84%9C-Duplicate-key-%EC%98%88%EC%99%B8%EA%B0%80-%EB%82%98%EB%8A%94-%EC%9D%B4%EC%9C%A0%EC%99%80-%ED%95%B4%EA%B2%B0%EB%B2%95"]
---

Java Stream으로 `List`를 `Map`으로 바꿀 때 `Collectors.toMap()`을 자주 사용합니다.  
그런데 운영 중 데이터가 조금만 “예상과 다르게” 들어오면 아래 예외로 바로 실패하는 경우가 있습니다.

- `IllegalStateException: Duplicate key ...`

이번 글에서는 **왜 발생하는지**, **어떤 상황에서 자주 터지는지**, 그리고 **실무에서 가장 많이 쓰는 해결 패턴**을 정리합니다.

## 1. 문제: `Collectors.toMap()`이 갑자기 터진다

아래처럼 `List`를 `Map`으로 변환하는 코드가 있다고 해봅시다.

```java
Map<String, Item> map = items.stream()
    .collect(Collectors.toMap(Item::getKey, i -> i));
```

이 코드는 **key가 유일하다**는 전제에서만 정상 동작합니다.

만약 `items` 내부에 동일한 key가 2개 이상 존재하면, 런타임에 즉시 예외가 발생합니다.

## 2. 원인: “중복 key를 어떻게 처리할지” 정의가 없기 때문

`Collectors.toMap(keyMapper, valueMapper)` 기본 형태는 다음 전제를 갖습니다.

- key는 반드시 유일해야 한다.
- 중복 key가 나오면 어떤 값을 유지할지 결정할 수 없다.
- 따라서 예외(IllegalStateException)를 던진다.

즉, 데이터가 살짝만 변해도 **개발 단계에서 놓친 중복 케이스가 운영에서 폭발**할 수 있습니다.

## 3. 중복 key가 생기는 대표적인 실무 케이스

중복 key는 생각보다 흔합니다.

- DB join 결과가 중복 row를 만든 경우
- 외부 API/배치/캐시 병합 과정에서 같은 key가 섞여 들어온 경우
- key 정규화 로직(`trim`, `toLowerCase`) 때문에 서로 다른 값이 같은 key로 합쳐진 경우
- “기본 값 + 커스텀 값”처럼 여러 소스에서 합쳐지면서 충돌한 경우

## 4. 해결 방법 1: merge function으로 “중복 시 규칙”을 명시한다 (가장 흔한 해법)

중복이 **정상적으로 발생할 수 있는 구조**라면, `toMap()`에 merge function을 넣어야 합니다.

### 4-1) 먼저 들어온 값을 유지 (첫 값 우선)

```java
Map<String, Item> map = items.stream()
    .collect(Collectors.toMap(
        Item::getKey,
        i -> i,
        (oldVal, newVal) -> oldVal
    ));
```

### 4-2) 나중에 들어온 값으로 덮어쓰기 (최신 값 우선)

```java
Map<String, Item> map = items.stream()
    .collect(Collectors.toMap(
        Item::getKey,
        i -> i,
        (oldVal, newVal) -> newVal
    ));
```

 선택 기준 예시

- “최신 데이터가 더 정확하다” → `newVal`
- “최초 정의가 스펙이다(고정)” → `oldVal`

## 5. 해결 방법 2: 중복이 ‘데이터 품질 이슈’면 더 친절하게 실패시킨다

중복 자체가 **있으면 안 되는 상태**라면, 덮어쓰는 방식은 오히려 문제를 숨깁니다.  
이럴 땐 **중복을 감지하되 메시지를 명확히** 남기는 게 좋습니다.

```java
Map<String, Item> map = items.stream()
    .collect(Collectors.toMap(
        Item::getKey,
        i -> i,
        (a, b) -> {
            throw new IllegalStateException("Duplicate key detected: " + a.getKey());
        }
    ));
```

 장점

- 장애 원인이 “중복 key”임을 바로 알 수 있음
- 데이터 소스 수정/정제 작업으로 빠르게 연결 가능

## 6. 해결 방법 3: key 하나에 값 여러 개가 정상이라면 `groupingBy`를 쓴다

“key는 같을 수 있고, 값이 여러 개 존재하는 게 정상”이면  
애초에 `Map<K, List<V>>` 구조가 맞습니다.

```java
Map<String, List<Item>> grouped = items.stream()
    .collect(Collectors.groupingBy(Item::getKey));
```

이후 우선순위 규칙(최신/우선순위/특정 타입)을 적용해서 최종 단일 값을 선택할 수도 있습니다.

## 7. 운영에서 중복 key를 빠르게 찾는 방법 (사전 진단)

중복이 있는지 먼저 확인하고 싶다면, count로 집계해보는 게 가장 빠릅니다.

```java
Map<String, Long> dupCounts = items.stream()
    .collect(Collectors.groupingBy(Item::getKey, Collectors.counting()));

dupCounts.entrySet().stream()
    .filter(e -> e.getValue() > 1)
    .forEach(e -> System.out.println("DUP KEY=" + e.getKey() + ", cnt=" + e.getValue()));
```

## 8. 정리

- `Collectors.toMap()`은 중복 key를 기본적으로 허용하지 않는다.
- 중복이 정상이라면 → **merge function으로 충돌 규칙을 정의**
- 중복이 비정상이라면 → **중복 감지 후 명확히 실패**
- key에 값이 여러 개가 정상이라면 → **groupingBy로 구조를 바꾸는 게 정답**

운영에서 `Duplicate key`가 한 번이라도 터졌다면, “중복이 절대 없을 것”이라는 가정이 깨진 것입니다.  
이제는 데이터 특성에 맞는 수집 방식(merge vs fail-fast vs grouping)을 선택하는 게 더 안전합니다.
