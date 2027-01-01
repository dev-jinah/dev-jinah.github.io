---
title: "What I learned by building DNS servers, and the door I left open"
description: "In 2016 I set up BIND from the root zone down to my own domain. Now I understand why one of those settings was dangerous."
category: security
date: 2016-07-04
updated: 2027-01-01
origin: ["https://it1jina.tistory.com/15", "https://it1jina.tistory.com/16", "https://it1jina.tistory.com/17", "https://it1jina.tistory.com/18", "https://it1jina.tistory.com/19", "https://it1jina.tistory.com/20", "https://it1jina.tistory.com/75", "https://it1jina.tistory.com/123"]
---

In the first week of July 2016, I built several DNS servers on virtual machines: one for the root zone (`.`), one for `com.`, one for my own domain, and a caching server. Then I connected them. I repeated the exercise often enough to write a separate review post.

It meant that I learned how a name becomes an IP address from configuration files, and not only from a diagram.

## How a name is found

```text
my PC → caching DNS server
         ├─ root server:  "who knows about com?"
         ├─ com server:   "who knows about example.com?"
         └─ example.com:  "www is at this address"
```

No server knows the whole answer. Each one only knows who to ask next, which is called delegation. The caching server remembers the result for as long as the TTL allows.

Today you can watch this with `dig`.

```bash
dig +trace www.example.com
```

## Record types

| Type | Purpose |
| --- | --- |
| A, AAAA | Points a name to an IPv4 or IPv6 address |
| CNAME | An alias for another name |
| NS | The servers responsible for a zone |
| MX | Where mail should be delivered |
| TXT | Domain ownership and policies such as SPF |
| SOA | Basic information and the serial number of a zone |

If you edit a zone file and forget to raise the serial number in the SOA record, the secondary servers will not pick up the change. People still get caught by this.

## The door I left open

My `named.conf` from class contained these lines.

```text
allow-query       { localhost; any; };
allow-query-cache { localhost; any; };
recursion yes;
```

They tell the server to look up any name for anyone. That was convenient in a classroom. On the internet it creates an **open resolver**. An attacker sends questions with the victim's address as the source, and much larger answers flood the victim. My server would have been helping with a DNS amplification attack.

Separating the roles prevents this.

```text
// Answers only for its own domain
options {
    recursion no;
    allow-transfer { 192.0.2.53; };   // secondary server only
};
```

```text
// Caching server for internal users
acl internal { 10.0.0.0/8; };
options {
    recursion yes;
    allow-recursion { internal; };
    allow-query-cache { internal; };
    dnssec-validation auto;
};
```

Zone transfers should also be limited to the secondary servers. Otherwise, anyone can download the full list of hosts in your domain. My 2016 notes did get this part right.

## What is different now

- **Names:** the terms are primary and secondary, not master and slave.
- **DNSSEC:** I had turned it off. It uses signatures to check that an answer was not changed on the way, and validation is now normally left on.
- **Encryption:** ordinary DNS is plain text. DoT and DoH make it harder for others to see which names you look up.
- **The 512-byte limit:** larger answers used to be retried over TCP. EDNS now allows bigger UDP responses. TCP port 53 is still needed for more than zone transfers, so do not block it.
- **Operations:** public domains often run on a managed service such as Route 53. Delegation, TTLs and record types work in the same way.

## When a domain does not resolve

```bash
dig www.example.com              # the answer from your current DNS
dig @8.8.8.8 www.example.com     # the answer from another one
dig NS example.com               # who is responsible
```

If the two answers differ, suspect a cache. If neither exists, check the delegation and the zone. This is when having built a DNS server by hand really helps.

## Reference

- [BIND 9 Administrator Reference Manual](https://bind9.readthedocs.io/)
