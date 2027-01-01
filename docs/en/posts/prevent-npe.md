---
title: "Five ways to avoid a NullPointerException in Java"
description: "From comparing with a literal to Objects, Optional and pattern matching."
category: java-spring
date: 2026-01-19
origin: ["https://velog.io/@jahappy/NullPointerExceptionNPE%EC%9D%84-%EB%B0%A9%EC%A7%80%ED%95%98%EB%8A%94-5%EA%B0%80%EC%A7%80-%EB%B0%A9%EB%B2%95"]
---

In code reviews I often see `equals()` called on a value that could be `null`. It works until the day it is. Here are five ways to avoid that.

## 1. Call equals() on the literal

Start from the value you know is not `null`.

```java
String ptr = null;

// Throws a NullPointerException
if (ptr.equals("abc")) { ... }

// Safe
if ("abc".equals(ptr)) { ... }
```

## 2. Check at the start of the method

Fail early, with a message that explains the problem.

```java
public static int getLength(String s) {
    if (s == null) {
        throw new IllegalArgumentException("The argument cannot be null");
    }
    return s.length();
}
```

## 3. Give a default value

For simple cases, the ternary operator is enough.

```java
String s = null;

System.out.println((s == null) ? "0" : s.length());
```

## 4. Use Optional when a value may be missing

`Optional` tells the caller that there might be no result.

```java
Optional<String> optVal = Optional.ofNullable(null);

String result = optVal.orElse("default");
```

It works best as a return type. I avoid using it for fields and parameters.

## 5. Use the Objects class

This is the one I recommend for comparisons. `Objects.equals(a, b)` handles `null` on both sides.

```java
String aa = null;
String bb = "google";

if (Objects.equals(aa, bb)) {
    // ...
}
```

`Objects.requireNonNull()` is also useful. It throws right away, so you see where the `null` came from and not where it finally caused trouble.

## Bonus: pattern matching

Since Java 16, `instanceof` can check the type and assign a variable in one step. It is false for `null`, so no separate check is needed.

```java
if (obj instanceof String s && s.equals("target")) {
    System.out.println(s.toUpperCase());
}
```

I first wrote this list in 2022. Java has gained a lot since then, but the question I ask has not changed: will the next person understand what this code expects? A well-placed `Objects.equals()` or `Optional` answers that better than `if (obj != null)` on every other line.
