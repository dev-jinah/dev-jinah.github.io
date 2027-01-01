---
title: "Port already in use? How to stop a server cleanly"
description: "Reach for kill -9 in a hurry and the work in progress goes with it. Steps that remove both port conflicts and broken requests from your deploys."
category: infra
date: 2025-07-01
updated: 2027-01-01
period: half
---

You start the application and see `Port 8080 was already in use`. Find out who has it.

```bash
# Linux, macOS
lsof -nP -iTCP:8080 -sTCP:LISTEN

# Windows
netstat -ano | findstr LISTENING | findstr :8080
```

On your own machine, stop it and start again. If this error appears on a server at every deploy, it means something else: you are starting the new program before the old one has finished.

## kill and kill -9 are different

| Command | What the program receives | A chance to clean up |
|---|---|---|
| `kill` | "Please finish" (SIGTERM) | Yes |
| `kill -9` | Nothing. The system removes it | No |

I tested this with a Java program that prints a line as it shuts down. With `kill`, the line appeared and the exit code was 143. With `kill -9`, nothing was printed and the code was 137.

With `kill -9`, requests in progress are cut off. A batch job cannot record how far it got. Logs and messages still held in memory are lost.

## Finish what you accepted, then leave

```yaml
server:
  shutdown: graceful
spring:
  lifecycle:
    timeout-per-shutdown-phase: 30s
```

`graceful` stops accepting new requests and waits for current ones to finish, for up to 30 seconds. It is the default since Spring Boot 3.4. Turn it on yourself in earlier versions.

This covers web requests only. Thread pools you created need their own settings. For `ThreadPoolTaskExecutor`, set `setWaitForTasksToCompleteOnShutdown(true)` along with how long to wait. For a batch job that runs for minutes, do not wait for the end. Build it so that it can stop halfway and continue later.

## Make sure it has ended before you start

```bash
#!/usr/bin/env bash
set -euo pipefail

pid=$(cat app.pid)
kill "$pid"

for _ in $(seq 40); do
  kill -0 "$pid" 2>/dev/null || exit 0
  sleep 1
done

echo "still running after 40s: $pid" >&2
jcmd "$pid" Thread.print > "stuck-$pid.txt" || true
exit 1
```

`kill` sends a signal and returns at once. That is why scripts that start the new version on the very next line, or after `sleep 5`, run into port conflicts. Some days five seconds is not enough. Check that the process is gone before you move on.

If it will not end, do not go straight to `-9`. Save a thread dump first. It is your last chance to learn why. Wait longer than the 30 seconds you gave the application.

## You do not have to write this yourself

On a Linux server, systemd does it for you.

```ini
[Service]
ExecStart=/usr/bin/java -jar /app/app.jar
SuccessExitStatus=143
TimeoutStopSec=45
Restart=on-failure
```

It waits for the program to end, forces it after 45 seconds, and restarts it if it crashes. Without `SuccessExitStatus=143`, a clean stop is recorded as a failure.

If a start script calls Java, write `exec java -jar ...`. Without `exec`, the shell receives the signal and may never pass it on to Java. If a container always takes ten seconds to stop and is then killed, suspect this.

## With more than one server

You need one more step: take the server out of the front first, and then stop it.

1. Remove the server from the load balancer.
2. Wait a few seconds until no new requests arrive.
3. Send `kill` and wait for it to end.
4. Start the new version, and put it back once the health check succeeds.

Swap steps 1 and 3, and requests fail during those few seconds. If you see a handful of errors at every deploy, check this first.

## How to test it

Send a request that takes ten seconds, and deploy while it is running. That request should finish normally, and the other requests you keep sending during the deploy should show no errors.
