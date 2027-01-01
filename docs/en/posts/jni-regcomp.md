---
title: "Calling C from Java with JNI"
description: "We needed the C function regcomp(), so I connected it to Java. What I did then, and what I would weigh up now."
category: java-spring
date: 2026-01-18
origin: ["https://velog.io/@jahappy/JAVA%EC%97%90%EC%84%9C-C%EC%9D%98-%EC%84%B1%EB%8A%A5%EC%9D%B4-%ED%95%84%EC%9A%94%ED%95%A0-%EB%95%8C-JNI-%ED%99%9C%EC%9A%A9%EA%B8%B0"]
---

In a project in 2022, I needed to compile and validate regular expressions with `regcomp()`, a C function. This is what I did, along with what I think about it now.

## Why JNI?

I looked at the standard libraries in Java and JavaScript first. Regular expressions behave slightly differently in each language, and our results had to match an existing C library. Calling the C function directly was the most reliable way.

The Java Native Interface lets code running in the JVM call libraries written in C or C++.

## The steps

1. **Declare a native method** in a Java class with the `native` keyword.
2. **Generate the header file** with `javac -h`. Before JDK 10 removed it, this was a separate tool called `javah`.
3. **Write the C code** based on that header, using `regcomp()`, and compile it into a shared library.
4. **Load the library** with `System.loadLibrary()`.
5. **Run the Java program** and check that the native code works.

## What I would think about today

Back then I was focused on making it work. Now I would spend more time on the trade-offs.

- **Stability.** A memory error in the C code can crash the whole JVM. An exception handler in Java cannot catch it.
- **Portability.** The library has to be built again for every operating system and CPU architecture.
- **Debugging.** Problems on the border between Java and C are hard to trace.

JNI is still a good answer when you need something that only exists in native code. I would just make sure there is no simpler option first.

*This is a rewrite of a post from my personal blog in 2022.*
