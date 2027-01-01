---
title: "It works in debug and fails in release"
description: "Put real work inside a check, and that work disappears from the program you ship. A look at ASSERT in MFC and assert in Java."
category: java-spring
date: 2018-01-01
updated: 2027-01-01
period: half
---

Settings save correctly during development. In the released program they do not, and there is no error. The code is exactly the same.

```cpp
ASSERT(SaveSettings());   // Never saves in a release build
VERIFY(SaveSettings());   // Saves in both builds
```

The first line is to blame.

## ASSERT disappears when you ship

`ASSERT` checks something that must always be true. If it is false, the program stops during development and tells you. In a release build the whole statement is removed for speed, and any function called inside the brackets goes with it.

MFC has `VERIFY` for this. A release build still runs what is inside. It only stops checking the result.

My 2018 notes say just "Use VERIFY, not ASSERT." Here is the reason. Use `VERIFY` when you call a function and also want to know that it succeeded. If you are only checking a value, `ASSERT` is enough.

## Java has the same trap

```java
List<Integer> queue = new ArrayList<>(List.of(1));

assert queue.remove((Integer) 1);

System.out.println(queue.size());
```

Does it print 0 or 1? It depends on how you run it. Run normally, it prints `1`. With `java -ea`, it prints `0`. Assertions are off by default in Java, so `remove` never runs.

Tests behave differently. Gradle and Maven turn assertions on when they run tests, so the tests pass and only production is wrong.

`Debug.Assert` in C# is the same. I ran the same code both ways and got 0 in Debug and 1 in Release.

## Separate the work from the check

```java
boolean removed = queue.remove((Integer) 1);
assert removed : "queue should contain 1";
```

Do the work first and keep the result in a variable. Then check the variable. If the check disappears, the work is still there.

When you review code, read it as if every `assert` line had been deleted. If the result would change, fix it.

## Do not use assert for user input

```java
public void withdraw(int amount) {
    if (amount <= 0) {
        throw new IllegalArgumentException("amount must be positive: " + amount);
    }
    ...
}
```

A statement that is switched off in production cannot stop bad input. Values from outside can always be wrong, so throw an exception.

Use `assert` for things that can never happen if your own code is right. When one fails, it is the code that needs fixing, not the person who typed something.

## When it only breaks after release

- Does any `assert` or debug-only code change a value?
- Does a log line call a function? At some log levels it may never run.
- Did you test a file built in exactly the way you ship it?

The last is the surest. If you only ever check the development build, the program your users have has never been tested.
