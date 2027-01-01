---
title: "What to check when you cannot connect"
description: "\"It won't connect\" covers several different problems. Start by asking whether it is refused at once or times out, then narrow it down in order."
category: infra
date: 2017-07-01
updated: 2027-01-01
period: half
---

A program cannot reach a server. It could be the firewall, a stopped service or a wrong address. Check whatever comes to mind and you end up looking in the same place twice. Narrow it down step by step.

## Try the port first

```bash
# Windows
Test-NetConnection app.example.com -Port 8080

# Linux, macOS
nc -vz -w 3 app.example.com 8080
```

Many people start with `ping`, but a server that does not answer may be perfectly fine, because `ping` is often blocked. A successful `ping` does not mean that port 8080 is open either. Test the port you actually use.

`telnet host port` used to be the usual way. Windows no longer installs it by default, so `Test-NetConnection` is easier.

## Failures look different

| What you see | What it means | Where to look |
|---|---|---|
| Name not found | The address is unknown | DNS, spelling |
| Refused at once | You reached the server, but nothing is listening | Service, port number |
| Times out after a while | Lost on the way, or the answer cannot return | Firewall, security group, routing |
| Connects, then drops | A program closed it | Certificate, protocol, server log |

Being refused at once is good news in a way. The path is open, so you only need to look inside the server. Some firewalls are set to refuse as well, so confirm it on the server.

## Is anything listening on the server?

```bash
# Windows
netstat -ano | findstr LISTENING | findstr :8080

# Linux
ss -ltnp | grep 8080
```

Read the address part carefully. `127.0.0.1:8080` accepts connections only from the server itself. This is a common reason why it works on the server and nowhere else. `0.0.0.0:8080` or `[::]:8080` accepts connections from outside.

If nothing is listed, the service has not started. It may also look as if it is running but have failed to open the port, so read its startup log.

## Now the firewall

If it works on the server and not from outside, it is time for the firewall. There may be more than one: the server's own, network equipment, a cloud security group and security software on your PC. Go through them in order.

Do not turn everything off to test. It tells you that a firewall is involved but not which rule you need, and it is easy to forget to turn it back on. Open only the port you need, to the address that needs it, and test again.

## Check the name and the program

```bash
nslookup app.example.com
curl -v --connect-timeout 3 http://app.example.com:8080/health
```

If the port is open and only your program fails, `curl -v` shows how far it gets. You see the name lookup, the connection, the certificate and the response in turn.

## What to write when you ask for help

- From where to where, and which port
- Whether it was refused or timed out
- When it started, and whether another computer can connect
- The last thing that changed

"From the office PC, port 8080 times out after three seconds, but it works on the server itself" gets solved much faster than "It won't connect."
