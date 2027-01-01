---
title: "Revisiting my FTP, NFS and mail server exercises"
description: "In 2016 I only cared whether the servers worked. Here is how I would set them up safely."
category: security
date: 2016-07-07
updated: 2027-01-01
origin: ["https://it1jina.tistory.com/23", "https://it1jina.tistory.com/25", "https://it1jina.tistory.com/26", "https://it1jina.tistory.com/29", "https://it1jina.tistory.com/89"]
---

After DNS came file servers and mail servers. I made two imaginary companies exchange email. I also used NFS to solve the problem of several FTP servers each keeping their own copy of the same files.

My notes had one test: does it work? Now I ask a second question. Who else can get in?

## From FTP to SFTP

FTP sends the username, password and file contents as plain text. Anyone who can capture packets on the network can read them. It also uses separate connections for control and data, which makes firewall rules awkward.

If a server already runs SSH, you can use SFTP. An account that only uploads files can be locked into one place.

```text
Match Group sftpusers
    ChrootDirectory /srv/sftp/%u
    ForceCommand internal-sftp
    AllowTcpForwarding no
```

The `ChrootDirectory` must belong to root, and no one else should be able to write to it. Create a separate folder inside it for uploads. The idea is the same as `chroot_local_user=YES`, which I used in 2016 to keep FTP users in their home directory.

## NFS

With several FTP servers, every file has to be copied to each one. A single file server shared over NFS leaves one place to manage. That design still makes sense.

The problem was my configuration.

```text
/userdir 192.168.232.110(rw,no_root_squash,sync)
```

With `no_root_squash`, root on the client is also root on the shared folder. If that one client is compromised, the attacker has root access to the files. Keep the default, `root_squash`.

```text
/srv/shared 10.0.1.20(rw,sync,root_squash) 10.0.1.21(ro,sync,root_squash)
```

My notes also have a long section on fixing several ports for NFS. NFSv4 needs only TCP port 2049, so the firewall rule is much simpler.

## Mail

The hard part of the Sendmail exercise was that no mail arrived from outside. By default it only accepted connections from the machine itself, 127.0.0.1, so I changed it to listen on every address.

A mail server does need that. But if anyone can send mail through it to somewhere else, it becomes an **open relay** and will be used for spam. Only authenticated users should be able to send mail out.

These days, a working server is not enough to get your mail delivered. The receiving side checks who you are.

| Setting | What it answers |
| --- | --- |
| SPF | May this server send mail for the domain? |
| DKIM | Was the message changed on the way? |
| DMARC | What should happen if the checks fail? |

All three are published as TXT records in DNS, so this builds directly on the DNS exercise.

```text
example.com.         TXT "v=spf1 ip4:192.0.2.10 -all"
_dmarc.example.com.  TXT "v=DMARC1; p=quarantine; rua=mailto:dmarc@example.com"
```

For large volumes, a delivery service is usually more practical than your own server. Building and keeping a good sending reputation is harder than installing the software.

## Summary

| In 2016 | Today |
| --- | --- |
| Anonymous FTP, permission 777 | SFTP, key login, a dedicated folder |
| NFS with `no_root_squash` | NFSv4, `root_squash`, limited client addresses |
| My own Sendmail server | A delivery service with SPF, DKIM and DMARC |

First make it work, then check who can reach it. The second step is what my 2016 notes were missing.
