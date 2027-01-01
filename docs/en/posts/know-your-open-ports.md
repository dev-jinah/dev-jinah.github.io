---
title: "What does my server look like from outside? Port scanning for defence"
description: "I learned Nmap in a penetration testing class. The same ideas are a good way to check the servers you look after."
category: security
date: 2016-08-08
updated: 2027-01-01
origin: ["https://it1jina.tistory.com/109", "https://it1jina.tistory.com/110", "https://it1jina.tistory.com/118", "https://it1jina.tistory.com/120", "https://it1jina.tistory.com/122"]
---

In August 2016 I learned Nmap in a penetration testing class. The steps were to find which machines were on, see which ports were open, and work out what was running on them.

For someone who runs servers, the same tool has another use. It shows what an attacker would see first, so you can see it before they do.

::: warning Before you start
Scan only systems you manage or have written permission to test. For cloud servers, check the provider's testing policy as well.
:::

## Look from the inside first

The server itself knows best which program opened each port.

```bash
ss -tlnp
```

```text
LISTEN 0.0.0.0:443      nginx
LISTEN 127.0.0.1:8080   java
LISTEN 0.0.0.0:3306     mariadbd
```

Look at the addresses. `127.0.0.1` accepts connections only from the server itself, while `0.0.0.0` accepts them from anywhere. In this example the database is open to the outside, and that needs fixing right away.

## Then look from outside

To see the result after the firewall, check from another machine.

```bash
nmap -Pn -p- staging.example.com
```

| State | Meaning |
| --- | --- |
| open | A program answered |
| closed | Reachable, but nothing is listening |
| filtered | A firewall is blocking it, so Nmap cannot tell |

Compare this with the view from inside, and you will know whether the firewall is doing what you think.

Check whether versions are visible too.

```bash
nmap -sV -p 22,80,443 staging.example.com
```

Hiding the version does not fix anything. If you see an old one, take it as a reminder to update.

## Correcting my notes

Some of the options I wrote down have new names, and one was simply wrong.

| My notes | Now | Meaning |
| --- | --- | --- |
| `-sP` | `-sn` | Only check which hosts are up |
| `-P0`, `-PN` | `-Pn` | Assume the host is up and scan it |
| `-a` | `-A` | Detailed scan with OS and version |

## A scanner is not a penetration test

I wrote that vulnerability scanners "mostly just scan." That is right. They compare your system with a list of known problems, and they do it quickly. They will not notice that one customer can open another customer's order, because they do not know your business rules.

You need both.

- **Automated checks** for dependencies, container images and open ports, run regularly.
- **People** to look for gaps in permissions and business flows.

## Imagining an attack on a ticket site

On 24 August I wrote a scenario about attacking an imaginary exhibition centre. It included changed payment amounts, free tickets, stolen member data, swapped QR codes and infected documents.

Today I would call this threat modelling. A list of attacks becomes useful for design once each one is paired with a defence.

| Concern | Defence |
| --- | --- |
| Changed payment amount | Recalculate it on the server and compare it with the approved payment |
| Free tickets | Check permission in the ticket API and keep a record |
| Stolen member data | Limited access, encryption, a log of who looked at what |
| Swapped QR codes | Signed codes that work once |
| Infected documents | Isolate attachments, keep office PCs apart from servers |

## Checklist

- Are only the necessary ports open to the internet?
- Can the database and admin pages be reached only from inside?
- Does SSH accept keys only, from a limited set of addresses?
- Would you notice if a new port opened?

Do not check once and stop. Run it regularly and compare it with the last result. Whatever changed is what you need to look at.

## Reference

- [Nmap Reference Guide](https://nmap.org/book/man.html)
