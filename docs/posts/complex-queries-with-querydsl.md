---
title: "복잡한 조회를 Querydsl로 옮기기"
description: "조건이 있을 때만 붙는 검색, 종류별 개수, 기록이 없는 것 찾기. 옮길 때 편해지는 부분과 그대로 SQL로 두는 편이 나은 부분."
category: java-spring
date: 2021-01-01
updated: 2027-01-01
period: half
---

검색 조건이 다섯 개인 화면을 만든다. 조건은 입력했을 때만 붙어야 한다. 문자열로 쿼리를 만들면 `AND`를 언제 붙일지부터 복잡해진다. 컬럼 이름을 잘못 써도 실행해 봐야 안다.

Querydsl은 쿼리를 Java 코드로 쓴다. 엔티티에서 `QProduct` 같은 클래스를 만들어 주므로 컬럼 이름이 틀리면 컴파일할 때 잡힌다.

## 조건이 있을 때만 붙이기

```java
public List<Product> search(ProductSearch cond) {
    return queryFactory
            .selectFrom(product)
            .where(
                    nameContains(cond.name()),
                    categoryEq(cond.categoryId())
            )
            .orderBy(product.id.desc())
            .limit(50)
            .fetch();
}

private BooleanExpression nameContains(String name) {
    return hasText(name) ? product.name.contains(name) : null;
}

private BooleanExpression categoryEq(Long categoryId) {
    return categoryId != null ? product.category.id.eq(categoryId) : null;
}
```

`where`에 null을 넘기면 그 조건은 무시된다. 조건마다 작은 메서드로 나누면 이름만 읽어도 뜻이 보이고 다른 조회에서 다시 쓸 수 있다.

편한 만큼 조심할 점이 있다. 조건이 모두 null이면 전체를 조회한다. 목록이라면 개수를 제한하고, 수정이나 삭제에서는 조건이 하나도 없을 때 실행하지 않도록 막는다.

## 종류별 개수 세기

```java
NumberExpression<Long> soldOut = new CaseBuilder()
        .when(product.stock.eq(0)).then(1L)
        .otherwise(0L)
        .sum();

List<CategoryStock> result = queryFactory
        .select(Projections.constructor(CategoryStock.class,
                product.category.id,
                product.count(),
                soldOut))
        .from(product)
        .groupBy(product.category.id)
        .fetch();
```

SQL의 `CASE WHEN`도 쓸 수 있다. 개수를 셀 때는 해당하면 1, 아니면 0을 더하는 쪽이 읽기 쉽다. `count`를 쓰고 싶다면 해당하지 않는 경우를 null로 둬야 한다. `count`는 null이 아닌 값을 모두 세기 때문에 0도 한 건으로 센다.

결과는 `Tuple`로 들고 다니지 말고 바로 DTO로 받는다. `Tuple`이 서비스까지 올라가면 다른 계층도 Querydsl을 알아야 한다.

## 기록이 없는 것 찾기

한 번도 팔리지 않은 상품은 `notExists`로 찾는다.

```java
.where(JPAExpressions
        .selectOne()
        .from(orderItem)
        .where(orderItem.product.eq(product))
        .notExists())
```

`notIn`을 쓰면 목록에 null이 섞였을 때 결과가 사라진다.

## 정렬은 허용한 것만

화면에서 받은 컬럼 이름으로 정렬할 때 문자열을 그대로 넘기지 않는다. `PathBuilder`에 사용자의 입력을 넣어 `orderBy`에 쓰면 쿼리가 주입될 수 있다는 취약점이 공개돼 있다([CVE-2024-49203](https://nvd.nist.gov/vuln/detail/CVE-2024-49203)).

```java
private static final Map<String, ComparableExpressionBase<?>> SORTS = Map.of(
        "name", product.name,
        "price", product.price
);

ComparableExpressionBase<?> sort = SORTS.getOrDefault(cond.sort(), product.id);
```

허용할 이름을 정해 두고 그 안에서만 고른다.

## 지금 새로 시작한다면

원래의 Querydsl은 5.1.0 뒤로 공개된 버전이 없다. 위의 취약점은 이어서 관리되는 OpenFeign 쪽에서 5.6.1과 6.10.1에 고쳐졌다. 새로 쓴다면 `io.github.openfeign.querydsl`을 확인하고, 이미 쓰고 있다면 사용자가 보낸 정렬 값이 어디로 들어가는지부터 본다.

엔티티를 고쳤는데 `Q` 클래스를 찾지 못한다는 오류가 나면 만들어진 코드가 예전 것일 때가 많다. 지우고 다시 빌드한다. 만들어진 코드는 Git에 넣지 않는다.

## SQL로 두는 편이 나은 조회

- 통계처럼 테이블을 여럿 묶고 창 함수를 쓰는 조회
- 데이터베이스 전용 기능을 쓰는 조회
- 실행 계획을 보며 다듬은 조회

Java로 옮겨도 길고 복잡하다면 이득이 없다. 조건이 자주 바뀌는 검색은 Querydsl로, 모양이 고정된 큰 조회는 MyBatis나 네이티브 SQL로 나눠 쓰면 된다. 어느 쪽이든 실제로 실행된 SQL을 한 번은 읽어 본다.
