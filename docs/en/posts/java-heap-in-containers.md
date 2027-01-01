---
title: "You gave the container more memory, but the Java heap did not grow"
description: "Without a heap setting, Java uses only a quarter of the container's memory. How to set the heap and the limit together."
category: infra
date: 2023-07-01
updated: 2027-01-01
period: half
---

You gave the container 2 GB, and the application still fails with `OutOfMemoryError`. Monitoring shows that less than half of the container's memory is in use. If you never set the heap size, this is expected.

## The default is one quarter

If you do not set a maximum heap, Java takes about a quarter of the available memory. In a 2 GB container that is roughly 512 MB, and most of the rest sits unused.

Check the current value like this. Run it inside the container itself.

```bash
java -XX:+PrintFlagsFinal -version | grep -E "MaxHeapSize|MaxRAMPercentage"
```

## How to set it

Write the size with `-Xmx`, or use a percentage. With a percentage, the heap changes when you resize the container.

```yaml
resources:
  requests:
    memory: 2Gi
  limits:
    memory: 2Gi
env:
  - name: JAVA_TOOL_OPTIONS
    value: "-XX:MaxRAMPercentage=60"
```

## Never give the heap everything

Java needs memory outside the heap as well.

- Metaspace for class information
- A stack for every thread
- Direct memory, such as network buffers
- Compiled code and the garbage collector's own data

If the heap takes it all, the container goes over its limit, and the operating system kills the process at once.

## Two kinds of out of memory

| | OutOfMemoryError in Java | OOMKilled container |
| --- | --- | --- |
| Who stops it | The JVM | The Linux kernel |
| In the log | An exception | The application log simply ends |
| Heap dump | Possible | None |
| First step | Is the heap too small, or leaking? | Look at memory outside the heap, and the limit |

If you see exit code 137, suspect OOMKilled first.

## Leave room for the alert to work

If the heap only just fits normal use, a bug can use up what is left before anyone is warned. Two or three times the usual level is a reasonable start. Set the alert at a point where you still have time to act, such as 70% after a full GC.

The right numbers depend on your service. Run a load test and look at the heap and the container side by side.
