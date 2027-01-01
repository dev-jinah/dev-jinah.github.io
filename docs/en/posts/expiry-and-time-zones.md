---
title: "The coupon that expired nine hours early"
description: "UTC in the database, Korean time in the comparison. How LocalDateTime hides the bug, and how Instant and Clock prevent it."
category: java-spring
date: 2023-07-01
updated: 2027-01-01
period: half
---

Code that checks an expiry time is short and looks obvious.

```java
if (coupon.getExpiresAt().isBefore(LocalDateTime.now())) {
    expire(coupon);
}
```

Yet the coupon expires nine hours early. The database holds UTC, and the server runs on Korean time.

```text
expiry (UTC)             2027-01-01 15:00
the same moment in Korea 2027-01-02 00:00
now() on the server      2027-01-01 15:01  ← nine hours left, but treated as expired
```

## LocalDateTime does not know the time zone

`LocalDateTime` holds only what a clock on the wall says. It does not know which country the wall is in. You can compare a UTC value with a Korean one, and the compiler will not complain.

| Type | Meaning | Use it for |
| --- | --- | --- |
| `Instant` | One moment, the same everywhere | Expiry, creation and log times |
| `LocalDate` | A date | Birthdays, holidays |
| `LocalDateTime` | Date and time with no zone | When the zone is stored separately |
| `ZonedDateTime` | Date and time with a zone | Display, or "9 a.m. in Seoul" |

If the question is "has this moment passed?", use `Instant`.

## The fix

```java
private final Clock clock;

public boolean isExpired(Coupon coupon) {
    return !clock.instant().isBefore(coupon.getExpiresAt());
}
```

With a `Clock` passed in, a test can choose any time it likes.

```java
Clock fixed = Clock.fixed(Instant.parse("2027-01-01T15:00:00Z"), ZoneOffset.UTC);
```

Test just before, exactly at and just after the expiry. Decide as a team whether the exact moment counts as expired, and keep the answer in a test.

## Saving to the database

```yaml
spring:
  jpa:
    properties:
      hibernate:
        jdbc:
          time_zone: UTC
```

`DATETIME` in MariaDB does not store a time zone. The application, the database session and any batch scripts all have to use the same one. Put "UTC" in the column name or comment, and people running queries by hand will not be confused either.

## Screens and logs

Convert the time zone once, just before you show it. Let the API return a value that states its zone, such as `2027-01-01T15:00:00Z`, and let the screen convert it for the user.

Logs need the same care. If servers use different zones, entries appear nine hours away in your log tool, and it looks as if they are missing. Include the offset, as in `2027-01-02T00:00:00+09:00`, and it is the same moment wherever you read it.
