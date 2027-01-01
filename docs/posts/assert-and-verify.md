---
title: "디버그에서는 되는데 릴리스에서 안 되는 코드"
description: "확인하는 문장 안에서 일을 시키면 배포한 프로그램에서는 그 일이 사라진다. MFC의 ASSERT와 Java의 assert를 함께 살펴본다."
category: java-spring
date: 2018-01-01
updated: 2027-01-01
period: half
---

개발할 때는 설정이 잘 저장된다. 배포한 프로그램에서는 저장되지 않는다. 오류도 나지 않는다. 코드는 한 글자도 다르지 않다.

```cpp
ASSERT(SaveSettings());   // 릴리스 빌드에서는 저장하지 않는다
VERIFY(SaveSettings());   // 두 빌드에서 모두 저장한다
```

첫 줄이 범인이다.

## ASSERT는 배포할 때 사라진다

`ASSERT`는 "여기서는 반드시 참이어야 한다"를 확인하는 문장이다. 틀리면 개발하는 동안 바로 멈춰서 알려 준다. 배포용으로 빌드하면 속도를 위해 문장 전체가 없어진다. 괄호 안에서 부른 함수도 함께 없어진다.

MFC에는 `VERIFY`가 따로 있다. 배포용에서도 괄호 안은 실행하고, 결과만 확인하지 않는다.

2018년 필기에는 "ASSERT 대신 VERIFY를 사용"이라고만 적혀 있다. 이유까지 적자면 이렇다. 함수를 부르면서 성공했는지도 확인하고 싶을 때는 `VERIFY`를 쓴다. 값만 확인할 때는 `ASSERT`로 충분하다.

## Java에도 같은 함정이 있다

```java
List<Integer> queue = new ArrayList<>(List.of(1));

assert queue.remove((Integer) 1);

System.out.println(queue.size());
```

답은 0일까 1일까? 실행하는 방법에 따라 다르다. 그냥 실행하면 `1`, `java -ea`로 실행하면 `0`이 나온다. Java의 `assert`는 기본으로 꺼져 있어서 `remove`가 실행되지 않는다.

테스트에서는 결과가 다르다. Gradle과 Maven은 테스트를 돌릴 때 `assert`를 켠다. 그래서 테스트는 통과하고 운영에서만 틀린다.

C#의 `Debug.Assert`도 마찬가지다. 같은 코드를 Debug로 실행하면 0, Release로 실행하면 1이 나왔다.

## 일과 확인을 나눈다

```java
boolean removed = queue.remove((Integer) 1);
assert removed : "queue should contain 1";
```

먼저 일을 하고 결과를 변수에 담는다. 그 변수를 확인한다. 확인하는 줄이 사라져도 일은 그대로 남는다.

코드를 검토할 때는 `assert` 줄을 모두 지웠다고 생각하고 읽어 본다. 결과가 달라지면 고쳐야 한다.

## 사용자의 입력은 assert로 막지 않는다

```java
public void withdraw(int amount) {
    if (amount <= 0) {
        throw new IllegalArgumentException("amount must be positive: " + amount);
    }
    ...
}
```

운영에서 꺼져 있는 문장으로는 잘못된 입력을 막을 수 없다. 밖에서 들어오는 값은 언제든 틀릴 수 있으므로 예외를 던진다.

`assert`는 우리 코드가 맞다면 절대 일어나지 않을 일을 적을 때 쓴다. 틀렸을 때 고쳐야 할 것이 우리 코드인 경우다.

## 배포한 뒤에만 이상할 때

- `assert`나 디버그용 코드 안에서 값을 바꾸는 곳이 있는가?
- 로그를 남기는 줄에서 함수를 부르고 있지 않은가? 로그 단계에 따라 실행되지 않을 수 있다.
- 배포하는 것과 똑같이 빌드한 파일로 시험했는가?

마지막이 가장 확실하다. 개발용 빌드로만 확인하면 사용자가 쓰는 프로그램은 한 번도 시험하지 않은 셈이다.
