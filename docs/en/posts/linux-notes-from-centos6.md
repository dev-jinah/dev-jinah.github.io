---
title: "Linux notes from CentOS 6, updated for today"
description: "Commands and server settings from a 2016 class, rewritten for systemd. I also look back at chmod 777 and a root password of 1234."
category: infra
date: 2016-07-01
updated: 2027-01-01
origin: ["https://it1jina.tistory.com/4", "https://it1jina.tistory.com/6", "https://it1jina.tistory.com/7", "https://it1jina.tistory.com/8", "https://it1jina.tistory.com/9", "https://it1jina.tistory.com/14", "https://it1jina.tistory.com/27", "https://it1jina.tistory.com/28", "https://it1jina.tistory.com/83", "https://it1jina.tistory.com/84", "https://it1jina.tistory.com/85", "https://it1jina.tistory.com/97"]
---

My security class in July 2016 began with installing Linux. The first week of notes is a list of commands such as `pwd`, `cd`, `ls` and `ln -s`. After that come pages on setting up servers and opening firewall ports.

We used CentOS 6, which reached end of life on 30 November 2020. CentOS Linux 7 followed on 30 June 2024. If I were starting now, I would pick a distribution that still gets updates, such as Rocky Linux, AlmaLinux or Ubuntu LTS.

## What changed and what did not

The basic commands for files are the same. Managing services and networks is quite different.

| Task | My 2016 notes | Today |
| --- | --- | --- |
| Start a service | `service named start` | `systemctl start named` |
| Start it at boot | `chkconfig nfs on` | `systemctl enable nfs-server` |
| Install a package | `yum install` | `dnf install` |
| Open the firewall | `iptables -I INPUT ...` | `firewall-cmd --add-service=http` |
| Set an IP address | Edit `ifcfg-eth0` | `nmcli` |
| Reboot | `init 6` | `systemctl reboot` |
| Read logs | Files in `/var/log` | `journalctl -u name` |
| Connect remotely | `telnet` | `ssh` |

My notes compare telnet, which sends plain text, with SSH, which encrypts. There is nothing left to compare. Use SSH, and log in with a key rather than a password.

## Settings I would not use now

### Permission 777

I wrote this while setting up an FTP directory.

```bash
chmod -R 777 /ftp/ftpuser
```

It lets everyone read, write and execute. The permission error goes away, but a file uploaded by an attacker could be executed too. Set the right owner and open only what is needed.

```bash
chown -R ftpuser:ftpuser /srv/ftpuser
chmod 750 /srv/ftpuser
```

### A root password of 1234

It was only for practice, but habits like this tend to follow you to real servers. An application should never use the database root account. Give it its own account with only the permissions it needs.

```sql
CREATE USER 'shop_app'@'10.0.0.%' IDENTIFIED BY 'a long random value';
GRANT SELECT, INSERT, UPDATE ON shop.* TO 'shop_app'@'10.0.0.%';
```

### Turning SELinux off

Whenever something was blocked, I set `SELINUX=disabled`. That works, but you never learn what was blocked. It is better to switch to `permissive`, read the log, and allow only what is needed.

```bash
ausearch -m AVC -ts recent
```

## Kernel settings

Later that month I wrote down some `sysctl` settings for hardening a server. These are the ones still worth knowing. I have corrected a few names I had copied wrongly.

```ini
# This server is not a router
net.ipv4.ip_forward = 0
# Help against SYN floods
net.ipv4.tcp_syncookies = 1
net.ipv4.tcp_max_syn_backlog = 1024
# Ignore broadcast pings
net.ipv4.icmp_echo_ignore_broadcasts = 1
# Ignore attempts to change the route
net.ipv4.conf.all.accept_redirects = 0
net.ipv4.conf.all.accept_source_route = 0
# Drop packets with a spoofed source
net.ipv4.conf.all.rp_filter = 1
```

Save them in `/etc/sysctl.d/99-hardening.conf` and run `sysctl --system`. Check the current values first. Many of these are already safe by default, and pasting a long list from the internet can cause problems of its own.

## Still useful ten years later

The names have changed, but the order of checks has not. Is the service running? Is the port open? Are the permissions right? What does the log say?

```bash
systemctl status nginx
ss -tlnp
ls -l /var/www
journalctl -u nginx --since "10 min ago"
```

One line in my notes asks, "Who created this log, and how important is it?" It is a good place to start when something breaks.

## Reference

- [Red Hat: CentOS Linux EOL](https://www.redhat.com/en/topics/linux/centos-linux-eol)
