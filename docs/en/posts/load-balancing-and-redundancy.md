---
title: "One server can fail. The service should not."
description: "Layer 4 and 7, spanning tree, HSRP and port mirroring. What I learned on network hardware, and how it maps to the cloud."
category: infra
date: 2016-09-08
updated: 2027-01-01
origin: ["https://it1jina.tistory.com/86", "https://it1jina.tistory.com/125", "https://it1jina.tistory.com/126", "https://it1jina.tistory.com/127", "https://it1jina.tistory.com/128", "https://it1jina.tistory.com/129"]
---

In September 2016 the topic was availability. The notes open with some questions. "If a network device breaks, how do you keep the system running? Why does it matter? Have you tried it?"

The answer is simple: get rid of anything you have only one of. The hard part starts once you have two.

## What needs a second copy?

```text
user → line → firewall → load balancer → web server → database
```

If any of these exists only once, everything stops when it does. That is a single point of failure. A common mistake is to add more web servers and keep a single load balancer in front of them.

## Layer 4 and layer 7

| | Layer 4 | Layer 7 |
| --- | --- | --- |
| Looks at | IP address and port | URL, headers, cookies |
| Can do | Spread connections | Send `/api` and `/images` to different servers |
| Strength | Fast and simple | Fine control |
| On AWS | NLB | ALB |

With Nginx it looks like this.

```nginx
upstream app {
    least_conn;
    server 10.0.1.11:8080 max_fails=3 fail_timeout=30s;
    server 10.0.1.12:8080 max_fails=3 fail_timeout=30s;
}
```

## How do you know a server is healthy?

A load balancer has to stop sending traffic to a broken server. Checking that the port is open is not enough. The process may be running while every request fails because it cannot reach the database.

Spring Boot Actuator reports two things.

- **Liveness:** does the process need a restart?
- **Readiness:** can it take requests right now?

The load balancer should use readiness. Be careful about including the database in that check. If the database slows down for a moment, every server could be taken out at once.

## What changes when there are two

- **Sessions:** if logins are kept in memory, users are logged out when they reach the other server. Store sessions somewhere shared, such as Redis.
- **Files:** an upload must not exist on only one server. Use object storage.
- **Scheduled jobs:** the same batch runs twice. Use a lock so that only one server runs it. I wrote about that in [Running a scheduled job once across several servers](./scheduled-jobs-on-many-servers).
- **Capacity:** if both servers run at 70%, one of them cannot carry the full load alone.

People miss the last one most often. Having two servers is not the goal. Being able to live with one is.

## Redundancy in network devices

**Active-standby or active-active.** One device waits, or both work. My notes say there is no right answer. Standby is simple but leaves a device idle. Using both is more efficient and harder to configure.

**HSRP and VRRP.** Two routers share one virtual IP address. PCs use that address as their gateway, and if one router stops, the other takes it over. On Linux, Keepalived does the same job.

**Spanning tree.** With two paths between switches, frames can circle forever. Spanning tree keeps one path closed and opens it if the other fails. Today we use RSTP, which switches over faster.

## Watching the traffic

Sometimes you need to see the packets to understand a problem. A switch sends traffic only to the port that needs it, so you cannot see it from another port. Port mirroring copies the traffic for you.

```text
monitor session 1 source interface GigabitEthernet1/0/1
monitor session 1 destination interface GigabitEthernet1/0/24
```

Cloud platforms offer something similar, such as VPC Traffic Mirroring. It exposes the contents of the traffic, so be strict about who can use it.

## You only know when you unplug it

Believing that failover works is not the same as seeing it work. Pick a quiet time, switch one server off, and watch.

- How many seconds of errors were there?
- Did an alert arrive?
- Did it come back cleanly when you switched it on again?

"Have you tried it?" is still the best question to ask about redundancy.
