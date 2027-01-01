---
title: "분명히 저장했는데 예전 값으로 돌아간다"
description: "서로 다른 API가 같은 행을 동시에 고칠 때 생기는 갱신 손실. JPA의 기본 UPDATE가 왜 위험한지 살펴보고 @Version으로 막는다."
category: java-spring
date: 2023-07-01
updated: 2027-01-01
period: half
---

한 사람은 상품 이름을 고치고, 다른 사람은 같은 순간에 가격을 고친다. 둘 다 저장에 성공했다는 메시지를 봤다. 그런데 이름이 예전으로 돌아가 있다.

```text
A: 읽음 (이름=머그컵, 가격=10,000)
B: 읽음 (이름=머그컵, 가격=10,000)
A: 이름=유리컵으로 저장
B: 가격=12,000으로 저장 → 이름도 머그컵으로 다시 씀
```

오류도 없고 로그도 깨끗해서 "저장이 안 돼요"라는 문의로 발견하는 경우가 많다.

## B는 이름을 건드리지 않았는데

JPA는 바뀐 필드가 하나여도 기본으로 모든 컬럼을 UPDATE에 넣는다.

```sql
update product set name=?, price=? where id=?
```

B가 읽어 둔 예전 이름이 함께 저장된다. 하위 정보를 모두 지웠다가 다시 넣는 방식이라면 더 크게 부딪힌다. 이미 지워진 행을 고치려다 예외가 나기도 한다.

## 방법 1: 바꿀 컬럼만 바꾼다

```java
@Modifying(flushAutomatically = true, clearAutomatically = true)
@Query("update versioned Product p set p.price = :price where p.id = :id")
int changePrice(@Param("id") Long id, @Param("price") int price);
```

가격만 바꾸는 API라면 가격만 저장하는 것이 가장 분명하다. 엔티티에 `@DynamicUpdate`를 붙이는 방법도 있지만 어떤 컬럼이 나갈지 코드만 봐서는 알기 어렵다.

## 방법 2: 버전으로 확인한다

```java
@Entity
public class Product {

    @Id
    private Long id;

    private String name;
    private int price;

    @Version
    private long version;
}
```

저장할 때 `where id = ? and version = ?`가 붙는다. 그사이 누가 바꿨다면 바뀐 행이 없고 `OptimisticLockException`이 난다. 두 사람이 **같은 항목**을 고쳤을 때도 알 수 있다.

화면에서 수정할 때는 읽을 때의 버전을 화면까지 보냈다가 저장할 때 돌려받아야 한다. 서버에서 저장 직전에 다시 읽어 비교하면 사용자가 화면을 열어 둔 동안의 변경은 놓친다.

## 충돌했을 때

- **사람이 고친 것**: 409로 응답하고 "다른 사람이 먼저 수정했습니다"라고 알린다. 입력한 내용은 지우지 않는다.
- **시스템이 고친 것**: 다시 읽어 적용한다. 횟수를 정해 두고 그래도 안 되면 실패로 남긴다.

여기서 나는 예외는 흔히 있는 일이라 바로 ERROR로 알릴 필요는 없다. 재시도까지 실패했을 때 알리면 된다.

## 재현하기

운 좋게 순서가 겹쳐야 하는 문제라 손으로는 잘 안 나온다. 테스트에서 두 번 읽고, 첫 번째를 저장하고, 두 번째를 저장하면 확실히 재현된다. 고친 뒤에는 두 번째 저장이 실패하는지 확인한다.
