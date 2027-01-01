---
title: "Understanding callbacks and Java lambdas through C# delegates"
description: "Passing a method around like a value feels strange at first. One small book example, written in C#, Java and JavaScript."
category: java-spring
date: 2019-07-01
updated: 2027-01-01
period: half
---

When I learned C#, I spent a long time on `delegate`. My notes show that I typed out the book list example from Microsoft's documentation. Here is the same idea again, in the languages I use now.

## Separate the loop from the work

You want to pick the paperbacks from a list and print their titles. Next you want to add up their prices. The picking is the same and only the work changes. If the work comes in from outside, you write the picking once.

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

A `delegate` gives a name to a shape: a method that takes one book and returns nothing. Anything with that shape can be passed in. `EachPaperback` has no idea what the method does.

A method that you hand over to be called later is a callback.

## In Java, it is an interface

```java
void eachPaperback(Consumer<Book> process) {
    for (Book book : books) {
        if (book.paperback()) process.accept(book);
    }
}

eachPaperback(book -> System.out.println(book.title()));
```

Java has no separate syntax for the shape of a method. An interface with a single method plays that part, and the common shapes are already there.

| Shape | C# | Java |
|---|---|---|
| Takes a value | `Action<T>` | `Consumer<T>` |
| Takes one and returns another | `Func<T, R>` | `Function<T, R>` |
| Answers yes or no | `Predicate<T>` | `Predicate<T>` |
| Only returns a value | `Func<T>` | `Supplier<T>` |

In C# as well, people now use `Action` and `Func` more often than their own `delegate`.

## Variables from outside

The C# example adds to `total` inside the lambda. The same thing does not compile in Java, where an outside variable used in a lambda must not change.

You can get around it with an array, but for a sum there is no need.

```java
int total = books.stream()
        .filter(Book::paperback)
        .mapToInt(Book::price)
        .sum();
```

## In JavaScript, a function is just a value

```js
const eachPaperback = (process) =>
  books.filter((book) => book.paperback).forEach(process)
```

This is the shortest, since there is no type to declare. The price is that a wrong shape goes unnoticed until it runs.

## Something only C# has

You can attach several methods to one C# delegate with `+=`, and one call runs them all in order. A button's `Click` event works this way. What you attach you must also detach with `-=`, or a closed window may stay in memory. Forgetting to clean up after `addEventListener` in Vue is the same problem.

## When is it worth it?

Consider it when the same beginning and end appear twice around different middles. Opening and closing a transaction, measuring time and retrying on failure are good examples. If the code is used in one place, just write it there. It is easier to read.
