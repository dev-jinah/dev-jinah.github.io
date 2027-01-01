---
title: "Before you take a heap dump in production"
description: "The application freezes while the dump is written. How to drain traffic, take the dump and bring the server back."
category: java-spring
date: 2023-01-01
updated: 2027-01-01
period: half
---

A restart makes a memory problem go away, along with the evidence. You want a heap dump first. But if you just type the command on a live server, you may cause a new incident.

## The application stops while it is written

A heap dump writes every object to a file, and the application's threads stop until it is done. With a large heap and a slow disk, that can take tens of seconds. Any request in progress waits or fails.

## The order

1. Set the server's weight to 0 in the load balancer.
2. Wait for current requests to finish. Check that the access log has gone quiet.
3. Take the dump.
4. Restart the application.
5. Check that it is healthy, and send a request or two yourself.
6. Restore the weight and watch.

If you have only two servers, make sure the other one can carry all the traffic. If it is a busy time of day, it may be better to wait.

## The command

```bash
jcmd <pid> GC.heap_dump /data/dumps/app-20270101.hprof
```

By default this runs a full GC first and keeps only live objects, which is easier to read when you are looking for a leak. Add `-all` to include objects that are already unreachable.

## Why it fails

```bash
df -h /data/dumps
ls -ld /data/dumps
ps -o user,pid,cmd -C java
```

- **Space:** the file is about as large as the heap in use. If it shares a disk with your logs, filling it can stop logging too.
- **Write permission:** the Java process writes the file, not you. Its user must be able to write to the folder.
- **User:** if you run the command as a different user from the process, it may not connect.

## For when nobody is watching

```text
-XX:+HeapDumpOnOutOfMemoryError
-XX:HeapDumpPath=/data/dumps
```

With these two options set, the JVM saves a dump by itself when it runs out of memory. In a container, point the path at a volume that survives a restart.

## Treat the file as a secret

A heap can contain user data, session tokens and database passwords. Do not send it over chat or leave it on your laptop. Delete it when you are done, and decide who is allowed to download it.

## Take a second one to compare

One dump cannot tell you whether something is large or growing. Take one soon after a restart and another when memory is high. The difference shows you what grew.
