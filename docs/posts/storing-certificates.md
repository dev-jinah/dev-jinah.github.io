---
title: "인증서를 DB에 저장할 때 정하는 것들"
description: "일련번호는 숫자가 아니고, 이름은 유일하지 않다. 인증서를 관리하는 테이블을 설계하며 확인할 점."
category: security
date: 2023-07-01
updated: 2027-01-01
period: half
---

인증서를 몇 개만 쓸 때는 파일로 충분하다. 수가 늘어나 만료일을 한눈에 보고 싶어지면 DB에 정보를 저장하게 된다. 이때 컬럼 타입을 가볍게 정하면 나중에 데이터를 통째로 바꿔야 한다.

## 일련번호를 숫자로 저장하지 않는다

인증서의 일련번호는 이름 때문에 `BIGINT`에 넣고 싶어진다. 그런데 표준은 20바이트까지 허용하고 `BIGINT`는 8바이트다. 큰 값은 저장하지 못하거나 잘린다.

JavaScript는 더 일찍 틀어진다. 정수를 2의 53제곱까지만 정확하게 다루므로 화면에서 마지막 자리가 바뀐다.

계산할 일이 없는 번호는 문자열로 저장한다. `openssl`도 16진수로 보여 주니 맞춰 두면 비교하기 쉽다.

```java
X509Certificate certificate = (X509Certificate) CertificateFactory
        .getInstance("X.509")
        .generateCertificate(input);

String serial = certificate.getSerialNumber().toString(16);
String fingerprint = HexFormat.of().formatHex(
        MessageDigest.getInstance("SHA-256").digest(certificate.getEncoded()));
Instant expiresAt = certificate.getNotAfter().toInstant();
```

Java의 `toString(16)`은 소문자이고 맨 앞의 0을 뺀다. 다른 도구의 값과 비교하기 전에 같은 모양으로 맞춘다.

## 같은 인증서인지 확인하기

이름은 기준이 될 수 없다. 같은 도메인의 인증서를 갱신하면 이름이 같은 것이 두 개가 된다. 이름이 유일하다고 생각하고 한 건만 찾는 코드는 갱신한 날 오류를 낸다.

인증서 전체로 계산한 SHA-256 지문을 쓴다. 내용이 같으면 지문도 같다.

```sql
CREATE TABLE certificate (
    id          BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
    name        VARCHAR(255) NOT NULL,
    serial_hex  VARCHAR(40)  NOT NULL,
    fingerprint CHAR(64)     NOT NULL,
    expires_at  DATETIME     NOT NULL COMMENT 'UTC',
    UNIQUE KEY uk_fingerprint (fingerprint),
    KEY idx_expires (expires_at)
);
```

유일 인덱스가 있으니 기존 인증서를 모두 읽어 하나씩 비교할 필요가 없다. 같은 것을 두 번 등록하려고 하면 DB가 알려 준다.

## 개인키는 다르게 다룬다

인증서는 공개해도 되는 정보지만 개인키는 아니다.

- 가능하면 DB에 두지 않고 비밀 관리 도구에 맡긴다. DB에는 그 위치만 적는다.
- DB에 둬야 한다면 암호화하고, 암호화하는 키는 다른 곳에 둔다.
- 목록 API와 화면에는 내보내지 않는다. 엔티티를 그대로 JSON으로 바꾸면 나도 모르게 나간다.
- 로그에 요청 본문을 남긴다면 등록 요청은 빼야 한다.

목록을 조회할 때 [필요한 컬럼만 읽으면](./select-only-what-you-need) 속도와 보안을 함께 챙길 수 있다.

## 등록할 때 확인하기

잘못된 인증서는 등록할 때 막는 것이 가장 싸다.

- 인증서와 개인키가 서로 짝이 맞는가
- 쓰려는 도메인이 인증서의 SAN에 들어 있는가
- 이미 만료됐거나 아직 시작 전이 아닌가
- 중간 인증서가 빠지지 않았는가

마지막 항목은 내 브라우저에서는 잘 되는데 다른 기기에서만 실패하는 원인이 된다.

## 만료일

UTC로 저장하고 컬럼 설명에도 적는다. 이유는 [만료 시간과 시간대](./expiry-and-time-zones)에 정리했다.
