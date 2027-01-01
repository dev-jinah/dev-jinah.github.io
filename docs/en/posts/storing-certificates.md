---
title: "What to decide before storing certificates in a database"
description: "A serial number is not a number, and a name is not unique. Things to check when you design the table."
category: security
date: 2023-07-01
updated: 2027-01-01
period: half
---

Files are fine for a handful of certificates. Once there are many, you want to see every expiry date in one place, and the details move to a database. If you choose column types too quickly, you will be converting all of that data later.

## Do not store the serial number as a number

The name makes `BIGINT` tempting. But the standard allows serial numbers of up to 20 bytes, and a `BIGINT` has 8. Large values fail or get cut off.

JavaScript goes wrong even sooner. It handles integers exactly only up to 2 to the power of 53, so the last digits change on screen.

If you never calculate with it, store it as text. `openssl` shows it in hexadecimal, so using the same format makes comparison easy.

```java
X509Certificate certificate = (X509Certificate) CertificateFactory
        .getInstance("X.509")
        .generateCertificate(input);

String serial = certificate.getSerialNumber().toString(16);
String fingerprint = HexFormat.of().formatHex(
        MessageDigest.getInstance("SHA-256").digest(certificate.getEncoded()));
Instant expiresAt = certificate.getNotAfter().toInstant();
```

Java's `toString(16)` uses lower case and drops leading zeros. Bring values from other tools into the same shape before you compare.

## Is it the same certificate?

The name cannot tell you. Renew a certificate and you have two with the same name. Code that assumes the name is unique will fail on renewal day.

Use a SHA-256 fingerprint of the whole certificate. The same content always gives the same fingerprint.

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

With a unique index, you do not need to load every certificate and compare them. If you try to register one twice, the database tells you.

## Treat the private key differently

A certificate is public. Its private key is not.

- If you can, keep keys in a secret manager and store only the location in the database.
- If they must be in the database, encrypt them, and keep the encryption key somewhere else.
- Never return them from a list API. If you turn the entity straight into JSON, they can slip out.
- If you log request bodies, leave out the registration request.

[Reading only the columns you need](./select-only-what-you-need) helps with both speed and security here.

## Check at registration

It is cheapest to stop a bad certificate at the door.

- Do the certificate and private key belong together?
- Is the domain listed in the certificate's SAN?
- Has it expired, or not started yet?
- Is the intermediate certificate included?

The last one is why a site can work in your browser and fail on another device.

## Expiry date

Store it in UTC and say so in the column comment. I explain why in [The coupon that expired nine hours early](./expiry-and-time-zones).
