---
title: "I renewed the certificate. Why does it say expired?"
description: "The certificate you stored may not be the one being served. How to check from outside, and how not to miss a failed rollout."
category: infra
date: 2023-07-01
updated: 2027-01-01
period: half
---

The admin page says the certificate is good for three months. The browser says it has expired. Neither is lying. They are looking at different things.

## How a new certificate reaches the user

```text
issue → store → send to each server → load into memory → user
```

A renewal job usually checks the first two steps and reports success. If something fails later, the new certificate sits in storage while the server keeps the old one. The old one works until its expiry date, so nobody notices for a while.

## Check from outside

```bash
openssl s_client -connect shop.example.com:443 -servername shop.example.com </dev/null 2>/dev/null \
  | openssl x509 -noout -subject -serial -enddate
```

Do not leave out `-servername`. If one server handles several domains, you would get its default certificate.

Compare the serial number with the stored one. If they differ, sending or loading has failed. With several servers, put each server's address in `-connect` and check them one by one. If just one still has the old certificate, the page works on one refresh and fails on the next.

## Why a rollout gets lost

- The request to clear a cache failed, and nobody looked at the result.
- The file was replaced, but Nginx did not read it again. (See [restart and reload](./nginx-restart-vs-reload).)
- Several certificates were renewed at once, and one notification went missing.
- A server was down at the time and never heard about the change.

## Do not rely on notifications alone

Sooner or later, a "please reload" message gets lost. Have both of these.

1. **Retry.** Record the message in a database and repeat it until it succeeds.
2. **Compare regularly.** Every few minutes, each server compares what it has with what is stored.

With the second one in place, a lost message means a short delay and nothing worse.

## Alert on the real connection

An alert based on the stored date will miss this problem. Connect as a user would, and read the date from the certificate you receive. With the Prometheus blackbox exporter, it looks like this.

```yaml
- alert: CertificateExpiresSoon
  expr: probe_ssl_earliest_cert_expiry - time() < 14 * 24 * 3600
  for: 1h
```

If renewal runs 30 days before expiry, an alert at 14 days means the automation has been failing for two weeks. You still have time to fix it.

Public certificates will last only 47 days by 2029. Checking by hand will not keep up.
