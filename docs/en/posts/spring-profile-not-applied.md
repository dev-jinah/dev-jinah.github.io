---
title: "I started Spring Boot with prod, so why is it running as local?"
description: "Seven reasons a profile is not applied, roughly in the order I check them."
category: java-spring
date: 2026-02-25
origin: ["https://velog.io/@jahappy/Spring-Boot-prod%EB%A1%9C-%EC%8B%A4%ED%96%89%ED%96%88%EB%8A%94%EB%8D%B0-local%EB%A1%9C-%EC%9E%A1%ED%9E%8C%EB%8B%A4-%EC%9A%B4%EC%98%81%EC%97%90%EC%84%9C-%EC%A7%84%EC%A7%9C-%EB%A7%8E%EC%9D%B4-%ED%84%B0%EC%A7%80%EB%8A%94-%EC%9B%90%EC%9D%B8-TOP-7"]
---

You deploy to production, set the profile to `prod`, and the application starts without any error. Then you look at the log.

```text
The following profiles are active: local
```

Or this.

```text
No active profile set, falling back to default profiles: default
```

Because nothing fails, it can take a while to notice. These are the causes I check, starting with the most common.

## 1. A typo in the option

```text
Wrong:   -Dspring.profile.active=prod
Correct: -Dspring.profiles.active=prod
```

It is `profiles`, in the plural. Spring Boot ignores the wrong name without a warning.

## 2. JAVA_OPTS is set but never used

```bash
export JAVA_OPTS="-Dspring.profiles.active=prod"
java -jar app.jar
```

`java` does not read `JAVA_OPTS` by itself. You have to pass it.

```bash
java $JAVA_OPTS -jar app.jar
```

## 3. The option comes after -jar

```text
Wrong:   java -jar app.jar -Dspring.profiles.active=prod
Correct: java -Dspring.profiles.active=prod -jar app.jar
```

The JVM does not treat anything after the jar file as its own option. To put it at the end, use a program argument.

```bash
java -jar app.jar --spring.profiles.active=prod
```

## 4. application.yml has local as the default

```yaml
spring:
  profiles:
    active: local
```

A JVM option or environment variable takes priority over this value. But if the option never arrives, as in the first three cases, the application quietly uses `local`. I prefer not to set a default, so the mistake is easier to see.

## 5. An external configuration file

Spring Boot also reads configuration files next to the jar and in a `config` folder, and they override the ones packaged inside it. A file left over from an earlier deployment is a common cause.

## 6. The start script sets a profile

Look inside the script for something like this.

```bash
SPRING_PROFILES_ACTIVE=local
```

If the profile is set in more than one place, find out which one takes effect.

## 7. You are looking at a different process

- The old process never stopped.
- A jar in another folder was started.
- The new one failed because the port was in use.
- systemd or Docker is still running the previous version.

## Trust the log

The line printed at startup shows the profile that was actually applied. Both of these commands are reliable.

```bash
java -Dspring.profiles.active=prod -Dserver.port=8093 -jar app.jar

SPRING_PROFILES_ACTIVE=prod java -jar app.jar
```

The wrong profile can mean the wrong database, the wrong API or the wrong credentials. Checking that line takes a few seconds after each deployment, and it is worth it.
