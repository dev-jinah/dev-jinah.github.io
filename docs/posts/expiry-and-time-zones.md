---
title: "아홉 시간 일찍 만료되는 쿠폰: 만료 시간과 시간대"
description: "DB에는 UTC, 비교는 한국 시간. LocalDateTime이 만드는 조용한 버그를 Instant와 Clock으로 막는다."
category: java-spring
date: 2023-07-01
updated: 2027-01-01
period: half
---

만료 시간이 되면 처리하는 코드는 짧고 당연해 보인다.

```java
if (coupon.getExpiresAt().isBefore(LocalDateTime.now())) {
    expire(coupon);
}
```

그런데 쿠폰이 아홉 시간 일찍 만료된다. DB에는 UTC로 저장했는데 서버는 한국 시간으로 돌고 있기 때문이다.

```text
만료 시각 (UTC)       2027-01-01 15:00
같은 순간 (한국)      2027-01-02 00:00
서버의 now()          2027-01-01 15:01  ← 아직 9시간 남았는데 지났다고 판단
```

## LocalDateTime에는 시간대가 없다

`LocalDateTime`은 벽에 걸린 시계의 숫자만 담는다. 어느 나라 시계인지는 모른다. 그래서 UTC로 적은 값과 한국 시간으로 적은 값을 비교해도 컴파일러는 알려 주지 않는다.

| 타입 | 뜻 | 쓰는 곳 |
| --- | --- | --- |
| `Instant` | 전 세계 어디서나 같은 한 순간 | 만료, 생성, 로그 시각 |
| `LocalDate` | 날짜 | 생일, 공휴일 |
| `LocalDateTime` | 시간대 없는 날짜와 시간 | 시간대를 따로 저장할 때 |
| `ZonedDateTime` | 시간대가 있는 날짜와 시간 | 화면 표시, "서울 시간 오전 9시" |

"이 순간이 지났는가"를 묻는 일이라면 `Instant`를 쓴다.

## 고치기

```java
private final Clock clock;

public boolean isExpired(Coupon coupon) {
    return !clock.instant().isBefore(coupon.getExpiresAt());
}
```

`Clock`을 주입받으면 테스트에서 시간을 마음대로 정할 수 있다.

```java
Clock fixed = Clock.fixed(Instant.parse("2027-01-01T15:00:00Z"), ZoneOffset.UTC);
```

만료 바로 전, 정각, 바로 뒤를 모두 확인한다. 정각에 만료인지 아닌지는 팀에서 정하고 테스트로 남긴다.

## DB에 저장할 때

```yaml
spring:
  jpa:
    properties:
      hibernate:
        jdbc:
          time_zone: UTC
```

MariaDB의 `DATETIME`은 시간대를 저장하지 않는다. 애플리케이션, DB 세션, 배치 스크립트가 모두 같은 기준을 써야 한다. 컬럼 이름이나 설명에 UTC라고 적어 두면 직접 조회하는 사람도 헷갈리지 않는다.

## 화면과 로그

시간대 변환은 보여 주기 직전에 한 번만 한다. API는 `2027-01-01T15:00:00Z`처럼 끝에 기준이 붙은 값을 주고, 화면이 사용자의 시간대로 바꾼다.

로그도 마찬가지다. 서버마다 기준이 다르면 수집 도구에서 아홉 시간 뒤나 앞에 나타나 로그가 없는 것처럼 보인다. `2027-01-02T00:00:00+09:00`처럼 차이를 함께 남기면 어디서 보든 같은 순간이다.
