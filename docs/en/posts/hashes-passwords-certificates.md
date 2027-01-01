---
title: "Hashes, passwords and certificates: starting again from day one"
description: "I break a toy hash function from class, then update what I learned about MD5 and 1024-bit RSA."
category: security
date: 2016-07-01
updated: 2027-01-01
origin: ["https://it1jina.tistory.com/1", "https://it1jina.tistory.com/2", "https://it1jina.tistory.com/3", "https://it1jina.tistory.com/5", "https://it1jina.tistory.com/36", "https://it1jina.tistory.com/78", "https://it1jina.tistory.com/134"]
---

My notes from the first day of security class mention hashes, symmetric keys, public keys and certificates, all at once. Enigma and Bitcoin are on the same page. Most of it is just a list of words, so this post works through them.

## Making a hash function

To show how hashing works, the class used a small made-up algorithm.

1. Split the number into two halves.
2. Divide the first half by the second.
3. Keep only the 6th to 10th digits after the decimal point.

```text
1234567890 → 12345 / 67890 = 0.1818382677...
           → 82677
```

A long input becomes a short value, and it looks hard to go back. But it breaks easily. If you divide both halves by the same number, the ratio stays the same.

```text
0246913578 → 2469 / 13578 = 0.1818382677...
           → 82677
```

Two different inputs give the same result. That is a **collision**. Every hash function has collisions, because there are more possible inputs than outputs. In a good one, it is not practical to find them on purpose.

MD5, which I learned that day, no longer meets that standard, and neither does SHA-1. To check that a file has not changed, use SHA-256 or stronger.

```bash
sha256sum download.iso
```

## Do not store passwords with a fast hash

My notes list the attacks and one defence.

- **Brute force:** try every possible value.
- **Dictionary attack:** try a list of common passwords.
- **Rainbow table:** compare with hashes calculated in advance.
- **Defence:** add salt.

A salt is a random value, different for each user, that is added to the password. The same password then gives a different hash each time, so a table prepared in advance is useless.

What the notes leave out is speed. SHA-256 is good for checking files, but it is so fast that an attacker can test a huge number of guesses. For passwords, use an algorithm that is slow on purpose, such as Argon2id, scrypt or bcrypt.

```java
PasswordEncoder encoder = PasswordEncoderFactories.createDelegatingPasswordEncoder();

String stored = encoder.encode(rawPassword);           // save
boolean ok = encoder.matches(rawPassword, stored);     // check
```

The library creates the salt and stores it with the result.

The rules have changed too. NIST's 2025 guidelines require at least 15 characters when a password is the only way to log in, and say not to force capitals or symbols. They ask you to block passwords that are known to have leaked.

## Symmetric and public keys

| | Symmetric | Public key |
| --- | --- | --- |
| Keys | One shared key | A public and a private key |
| Speed | Fast | Slow |
| The hard part | Sharing the key safely | Knowing whose public key it is |
| Examples | AES | RSA, ECDSA |

HTTPS uses both. Public key methods confirm who the server is and agree on a temporary key. The data itself is then encrypted with a fast symmetric cipher.

In September I wrote that SHA-1 "is sometimes called encryption, but it is not." People still mix these up. Encryption can be reversed with a key. Hashing is not meant to be reversed.

## Certificates

A certificate authority signs a public key to vouch for its owner. The browser follows the signatures up to a root certificate it already trusts.

In class we created a key like this.

```bash
openssl genrsa -out ca.key 1024
```

A 1024-bit RSA key is no longer safe. Use 2048 bits or more, or an elliptic curve key.

```bash
openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 -out server.key
openssl req -new -key server.key -out server.csr -subj "/CN=www.example.com" \
  -addext "subjectAltName=DNS:www.example.com"
```

My notes say we signed our own certificates because we could not afford real ones. Today Let's Encrypt issues them for free.

They also last for a shorter time. The maximum for public certificates has been 200 days since 15 March 2026. It drops to 100 days on 15 March 2027 and to 47 days on 15 March 2029. Renewing them by hand with a calendar reminder will soon be impractical. Automate the renewal, and monitor the expiry date.

## What comes next

A large enough quantum computer would break RSA and elliptic curve cryptography. NIST published ML-KEM in 2024 as one of the replacements, and browsers and servers are adopting it. What we can do now is avoid hard-coding algorithms, so that they can be changed later.

## References

- [NIST SP 800-63B: Authenticators](https://pages.nist.gov/800-63-4/sp800-63b/authenticators)
- [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
- [DigiCert: TLS certificate validity FAQ](https://www.digicert.com/faq/tls-ssl-certificate-validity)
