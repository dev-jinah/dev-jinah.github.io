---
title: "Getting ready for the day a signing key changes"
description: "How to keep logins working when the other side rotates its keys: fetch, compare, and survive a failed download."
category: security
date: 2024-01-01
updated: 2027-01-01
period: half
---

To check a token signed by another system, you need its public key. Copying the key into a config file works well, until the day they change it.

## Keys come as a list

Public keys are usually published as JSON at a fixed address. This is called a JWKS.

```json
{
  "keys": [
    { "kid": "2027-01", "kty": "RSA", "use": "sig", "n": "...", "e": "AQAB" },
    { "kid": "2026-10", "kty": "RSA", "use": "sig", "n": "...", "e": "AQAB" }
  ]
}
```

There are two keys for a reason. When the new key goes into use, tokens signed with the old one are still around, so both must work for a while. The token's `kid` tells you which key to use.

## You may not need to write it

```java
@Bean
JwtDecoder jwtDecoder() {
    return NimbusJwtDecoder
            .withJwkSetUri("https://login.example.com/.well-known/jwks.json")
            .build();
}
```

Spring Security downloads the keys, keeps them, and fetches them again when it sees an unknown `kid`. For a login integration, this is enough.

Sometimes you have to build it yourself, for example to hand the keys to many servers or keep them in a database. These are the easy things to miss.

## If you build it yourself

**Do not compare the raw text.** A different line break or order looks like a change. Compare by `kid`, or calculate a fingerprint of each key.

**Replace the list. Do not add to it.** If you only add, old keys pile up. Removed keys matter too: if you still trust a retired key, rotating it achieved nothing. Swap the whole list in one transaction.

**If the download fails, keep the old keys.** Deleting them because of an error or an empty list would block every login. Check the format and replace only when it is valid. If it has been failing for days, someone should know.

**Do not fetch again for every unknown `kid`.** Anyone could send tokens with random values and make you flood the other server. Limit it to, say, once a minute.

**Never trust an address inside the token.** Fix the address in your own configuration.

## Log only when something changes

If a job that runs every few minutes writes out all the keys, the log soon becomes useless.

| Situation | Level | What to log |
| --- | --- | --- |
| No change | DEBUG | That it was checked |
| Keys changed | INFO | Which `kid` was added or removed |
| One failure | WARN | Address, status code, last success |
| Failing for a long time | ERROR | What will break if it continues |

## Rehearse a rotation

In a test environment, add a second key, send a token signed with it, then remove the old one. That is much better than doing it for the first time on the real day.
