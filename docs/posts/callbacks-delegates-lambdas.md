---
title: "C# delegate로 이해하는 콜백과 Java 람다"
description: "메서드를 값처럼 넘긴다는 말이 처음에는 낯설다. 책 목록 예제 하나를 C#, Java, JavaScript로 써 보며 비교했다."
category: java-spring
date: 2019-07-01
updated: 2027-01-01
period: half
---

C#을 배울 때 `delegate`에서 오래 머물렀다. 필기를 보면 Microsoft 문서의 책 목록 예제를 따라 쓴 흔적이 있다. 같은 생각을 지금 쓰는 언어로 다시 정리해 본다.

## 반복하는 부분과 하는 일을 나눈다

책 목록에서 문고판만 골라 제목을 출력하고 싶다. 다음에는 가격을 더하고 싶다. 고르는 코드는 같고 하는 일만 다르다. 하는 일을 바깥에서 받으면 고르는 코드를 한 번만 쓰면 된다.

```csharp
delegate void ProcessBook(Book book);

void EachPaperback(ProcessBook process)
{
    foreach (var book in books)
        if (book.Paperback) process(book);
}

EachPaperback(book => Console.WriteLine(book.Title));

int total = 0;
EachPaperback(book => total += book.Price);
```

`delegate`는 "책 하나를 받고 돌려주는 값이 없는 메서드"라는 모양에 이름을 붙인 것이다. 그 모양에 맞으면 무엇이든 넘길 수 있다. `EachPaperback`은 넘겨받은 메서드가 무엇을 하는지 모른다.

이렇게 넘겨준 메서드를 나중에 불러 주는 것을 콜백이라고 한다.

## Java에서는 인터페이스로

```java
void eachPaperback(Consumer<Book> process) {
    for (Book book : books) {
        if (book.paperback()) process.accept(book);
    }
}

eachPaperback(book -> System.out.println(book.title()));
```

Java에는 메서드의 모양을 나타내는 문법이 따로 없다. 메서드가 하나뿐인 인터페이스가 그 역할을 한다. 자주 쓰는 모양은 미리 만들어져 있다.

| 모양 | C# | Java |
|---|---|---|
| 받기만 한다 | `Action<T>` | `Consumer<T>` |
| 받아서 바꿔 준다 | `Func<T, R>` | `Function<T, R>` |
| 참인지 답한다 | `Predicate<T>` | `Predicate<T>` |
| 주기만 한다 | `Func<T>` | `Supplier<T>` |

C#에서도 요즘은 `delegate`를 직접 만들기보다 `Action`과 `Func`를 쓴다.

## 바깥의 변수

C# 예제에서는 `total`을 람다 안에서 더했다. Java에서 똑같이 쓰면 컴파일되지 않는다. 람다 안에서 쓰는 바깥 변수는 바뀌지 않아야 한다.

배열에 담아 피해 갈 수도 있지만, 합계를 구한다면 그럴 필요가 없다.

```java
int total = books.stream()
        .filter(Book::paperback)
        .mapToInt(Book::price)
        .sum();
```

## JavaScript에서는 함수가 그냥 값이다

```js
const eachPaperback = (process) =>
  books.filter((book) => book.paperback).forEach(process)
```

타입을 먼저 정할 일이 없어서 가장 짧다. 대신 모양이 맞지 않아도 실행할 때까지 모른다.

## C#에만 있는 것

C#의 delegate에는 `+=`로 메서드를 여러 개 붙일 수 있다. 한 번 부르면 붙인 순서대로 모두 실행된다. 버튼의 `Click` 이벤트가 이렇게 동작한다. 붙인 것은 `-=`로 떼어야 한다. 떼지 않으면 화면을 닫아도 객체가 메모리에 남는 원인이 된다. Vue에서 `addEventListener`를 하고 정리하지 않을 때 생기는 문제와 같다.

## 언제 쓰면 좋을까

앞뒤는 같고 가운데만 다른 코드가 두 번 나오면 생각해 본다. 트랜잭션 열고 닫기, 시간 재기, 실패하면 다시 하기가 좋은 예다. 한 곳에서만 쓰는 코드라면 그냥 쓰는 편이 읽기 쉽다.
