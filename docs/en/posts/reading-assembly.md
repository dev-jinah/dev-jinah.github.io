---
title: "The summer I read hello world in assembly"
description: "Notes from my first look at the stack and registers, and why they are useful to Java developers."
category: security
date: 2016-08-10
updated: 2027-01-01
origin: ["https://it1jina.tistory.com/111", "https://it1jina.tistory.com/113", "https://it1jina.tistory.com/114", "https://it1jina.tistory.com/119", "https://it1jina.tistory.com/121"]
---

In August 2016 I opened a small C program in a debugger and read the machine code. The exercise was to follow one line, `printf("hello world")`, step by step.

It is useful background for Java developers too, because it explains stack traces and memory.

## What happens when you call a function

In a 32-bit program, a function begins and ends like this.

```text
push ebp          ; save the previous function's base
mov  ebp, esp     ; set the base for this function
sub  esp, 16      ; make room for local variables
...
mov  esp, ebp     ; clean up
pop  ebp          ; restore the previous base
ret               ; go back to the return address
```

The space each function uses is called a stack frame. `call` puts the return address on the stack and jumps. `ret` takes it off and goes back.

```text
high addresses
┌────────────────┐
│ arguments      │
│ return address │ ← saved by call
│ previous ebp   │
│ local variables│
└────────────────┘
low addresses
```

A `StackOverflowError` in Java is the same story. Every method call adds a frame, and endless recursion uses up the space. The stack trace in an exception is that pile of frames, read from the top.

## Why the return address matters

The return address sits close to the local variables. In C, writing past the end of an array can overwrite it. That is a buffer overflow, and it can send the program somewhere it should never go.

Several defences exist because of this.

| Defence | What it does |
| --- | --- |
| Stack canary | Puts a marker before the address and checks whether it changed |
| DEP, NX | Stops code from running in areas meant for data |
| ASLR | Changes the memory layout each time |

If you open the same program in a debugger twice and the addresses differ, ASLR may be the reason.

Languages that check array bounds, such as Java and Rust, rarely have this problem. Calling C through [JNI](./jni-regcomp) brings the risk back.

## Conditions look reversed

```c
if (a < b) {
    doSomething();
}
```

```text
cmp  eax, ebx     ; calculate a - b, keep only the flags
jge  skip         ; skip if a >= b
call doSomething
skip:
```

The code says `<`, but the assembly uses the opposite, `jge`. It is simpler to skip the block when the condition is false.

My notes give the condition for `jge` as `SF=OF or ZF=1`, which is not quite right. It is just `SF=OF`. When the two values are equal, the result is zero and both flags are 0, so that case is already covered.

## DLLs

A DLL is a set of functions that several programs can share. A program loads it while running and looks up functions by name.

```c
HMODULE dll = LoadLibraryExW(L"example.dll", NULL, LOAD_LIBRARY_SEARCH_SYSTEM32);
FARPROC fn  = GetProcAddress(dll, "DoWork");
```

In class I passed only a file name to `LoadLibrary`. Windows then searches several folders in order. If an attacker puts a file with the same name in a folder that is searched earlier, that file may run. It is safer to say where to look, as above.

Java has a similar problem. If two classes with the same name are on the classpath, the first one found is used. That is why mixed library versions lead to a `NoSuchMethodError`.

## If you want to try it today

- **Ghidra** is free and shows machine code as something close to C.
- **Compiler Explorer** puts C and assembly side by side in the browser, which is great for beginners.
- Most programs are now 64-bit. The registers are called `rbp` and `rsp`, and the first arguments are passed in registers, not on the stack.

In Java you can read bytecode with `javap -c`.

```bash
javap -c Hello.class
```

A Java developer rarely needs to write assembly. But reading a little takes some of the mystery out of what the computer does with your code.

::: warning Before you analyse a program
Start with your own programs or files published for practice. The terms of some commercial software forbid this kind of analysis.
:::
