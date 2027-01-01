---
title: "Is shared Wi-Fi really dangerous? ARP spoofing and SSL stripping"
description: "I practised man-in-the-middle attacks on my own machines in 2016. This time I look at them from the defender's side."
category: security
date: 2016-07-28
updated: 2027-01-01
origin: ["https://it1jina.tistory.com/90", "https://it1jina.tistory.com/92", "https://it1jina.tistory.com/98", "https://it1jina.tistory.com/99", "https://it1jina.tistory.com/100"]
---

At the end of July 2016 I used Kali Linux to practise man-in-the-middle attacks. The exercise was to sit between my own virtual machines and read what they sent.

I have left the attack commands out. What interests me now is why it worked, and what stops it today.

## ARP trusts everyone

A device uses ARP to find the MAC address of another device on the same network. The weakness is that ARP does not check the answers. It will even accept an answer to a question it never asked.

If an attacker keeps saying "I am the gateway," the victim's records change.

```text
normal: victim → gateway → internet
attack: victim → attacker → gateway → internet
```

The internet still works, so the victim has little reason to notice.

## Does encryption solve it?

If someone intercepts HTTPS, the certificate does not match and the browser shows a warning. SSL stripping avoids that warning by keeping the victim from ever reaching HTTPS.

In 2016 many sites used HTTPS only for the login step. A user opened the `http://` address and the server sent them on to HTTPS. The attacker simply changed that redirect.

```text
victim ── HTTP ── attacker ── HTTPS ── server
```

The server sees a secure connection, and the victim sees no warning. My notes say that sites should consider using SSL everywhere, but worry about the extra traffic and CPU load.

## What has changed

That worry has mostly gone. CPUs support encryption directly, and TLS 1.3 connects faster. Running the whole site on HTTPS is now normal.

There is still a gap if the very first visit uses HTTP. HSTS closes it.

```text
Strict-Transport-Security: max-age=31536000; includeSubDomains
```

After receiving this header, the browser refuses to use plain HTTP for that site until the time runs out. It switches to HTTPS by itself, so there is no redirect for an attacker to change.

Spring Security adds this header to HTTPS responses by default. In Nginx, you set it yourself.

```nginx
server {
    listen 80;
    server_name example.com;
    return 301 https://example.com$request_uri;
}

server {
    listen 443 ssl;
    server_name example.com;
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
}
```

Add `includeSubDomains` only when every subdomain supports HTTPS. Once browsers have stored the setting, it is hard to undo. Start with a short `max-age`.

Mark cookies as `Secure` too, so they are never sent over HTTP.

## Stopping it on the network

Developers can take care of HTTPS and HSTS. Network teams can stop the attack at the switch.

- **Port security** limits which MAC addresses can use a port. My notes cover this one in detail.
- **DHCP snooping** blocks unknown DHCP servers and records who received which address.
- **Dynamic ARP inspection** drops ARP replies that do not match those records. This one targets ARP spoofing directly.
- **Separate networks** keep guest Wi-Fi away from internal systems.

## So what about the café?

It is much safer than it was in 2016. Most sites use HTTPS, and browsers show clear warnings. Two habits are still worth keeping.

- Never click past a certificate warning.
- Use a VPN, or whatever method your company requires, for work systems.

My old notes say that most people ignore warnings without thinking. The technology has improved, but the last check is still a person.

::: warning Before you try this
Practise only in an isolated environment of your own. Intercepting other people's traffic without permission is illegal.
:::
