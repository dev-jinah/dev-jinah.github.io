---
title: "From the CEO to the intern: redesigning a firewall exercise"
description: "A 2016 scenario about blocking websites by job title turns out to cover rule order, the limits of IP addresses, and VPNs."
category: security
date: 2016-08-12
updated: 2027-01-01
origin: ["https://it1jina.tistory.com/24", "https://it1jina.tistory.com/112", "https://it1jina.tistory.com/113", "https://it1jina.tistory.com/114", "https://it1jina.tistory.com/115", "https://it1jina.tistory.com/117", "https://it1jina.tistory.com/132"]
---

One firewall exercise from August 2016 has a memorable scenario. A small company shares one public IP address, and everyone gets different rules.

- The CEO can go anywhere.
- The department head is blocked from stock trading sites and torrents.
- The deputy can use the web, but not gambling sites.
- One manager loses games. Another loses social media.
- The intern gets webmail and nothing else.

The notes even say what each person was caught doing. And nearly every important idea about firewalls is in there.

## Rules are read from the top

Most firewalls compare each connection with the rules in order and apply the first match. So the order changes the result.

```text
1. department head → torrents     block
2. department head → anywhere     allow
3. everything else                block
```

Swap 1 and 2, and torrents are no longer blocked. Put specific rules at the top and broad ones below. The last rule should always block everything else.

## In and out

To open a port, I added rules for both INPUT and OUTPUT.

```bash
iptables -I INPUT 1 -p tcp --dport 21 -j ACCEPT
iptables -I OUTPUT 1 -p tcp --dport 21 -j ACCEPT
```

For a server that receives requests, the second line is not needed. Responses leave **from** port 21, not **to** port 21. And a stateful firewall lets through replies to connections it has already allowed.

```bash
firewall-cmd --permanent --add-service=https
firewall-cmd --reload
```

It is also worth limiting where the server itself can connect. If it is ever compromised, that makes it harder to send data out.

## An IP address is not a person

Reading the notes again, I found a mistake. Two managers have the same address, `192.168.0.241`. One of them would get the other's rules.

It was a typo, but it points to a bigger problem. An IP address tells you where a device is, not who is using it. People change desks or edit their own address. On Wi-Fi it is even less reliable.

Modern firewalls can use the logged-in user and their group. If rules belong to roles such as "sales" or "development", they still work when people come and go.

## Ports are not enough

Social media uses port 443, just like every other website. A firewall that sees only addresses and ports cannot tell them apart. That is why the UTM appliance we used in class could also recognise applications.

| Type | Looks at | Stops |
| --- | --- | --- |
| Firewall | IP address, port | Connections that are not allowed |
| Application control | Which service it is | Certain apps and sites |
| IPS | Patterns in the traffic | Known attacks |
| WAF | HTTP requests | Web attacks such as SQL injection and XSS |

My notes add that every extra feature costs more, so consider simpler methods such as blocking by domain. Trying the simple option first is still good advice.

## Working from outside: VPN

In September I set up a VPN to reach the office network from home. My notes list PPTP, L2TP, IPsec and SSL VPN side by side.

- **PPTP** should not be used. It was broken long ago.
- Choose between **IPsec with IKEv2**, **WireGuard** and a **TLS-based VPN**, depending on your environment.
- In class the shared key was a short value starting with `1234`. In real life, give each user a certificate and require multi-factor authentication.

A VPN often opens the whole internal network to anyone who connects. If one laptop is infected, the damage can spread widely. Checking the person and the device, and then opening only the systems they need, is the idea behind **zero trust**.

## How I would design it now

```text
1. Block everything by default
2. All staff: web (443) and company DNS only
3. By role: development servers for developers, accounting for finance
4. Admin pages: named people and devices, with MFA
5. Guest Wi-Fi: internet only, separate from the internal network
6. Write an owner, a reason and an expiry date for every rule
```

Number 6 matters most. After a few years there will be rules that nobody can explain and nobody dares to delete.

If a company monitors or blocks what its staff do online, it needs a clear policy first, and people need to know about it. That is the part the 2016 scenario left out.
