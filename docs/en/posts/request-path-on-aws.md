---
title: "How a request reaches your server on AWS"
description: "Route 53, ALB, security groups and Auto Scaling, in the order a request meets them, and why deployments cause errors."
category: infra
date: 2023-02-07
updated: 2027-01-01
origin: ["https://it1jina.tistory.com/252", "https://it1jina.tistory.com/253", "https://it1jina.tistory.com/254", "https://it1jina.tistory.com/255", "https://it1jina.tistory.com/264", "https://it1jina.tistory.com/265"]
---

My notes from February 2023 cover Route 53, load balancers, security groups and Auto Scaling in separate posts. In practice, one request passes through all of them. Here they are in that order.

```text
browser → Route 53 → ALB → (security group) → several EC2 servers
                                            └ Auto Scaling keeps the count
```

## 1. Route 53: finding the address

To point a domain at a load balancer, use an **alias record**. The load balancer's IP addresses can change, so do not write them in an A record. A CNAME cannot be used for a bare domain such as `example.com`. An alias solves both problems.

My notes say that Route 53 copies records to several regions so that users get an answer from nearby. What really happens is that you run servers in each region, and **latency-based routing** returns the address of the faster one. Route 53 does not copy your servers.

I wrote about how DNS works in [What I learned by building DNS servers](./dns-server-then-and-now).

## 2. ELB: choosing a server

My notes list three types. This is how I would choose now.

| Type | When |
| --- | --- |
| ALB | HTTP and HTTPS, with routing by path or domain |
| NLB | TCP and UDP, fixed IP addresses, or a very large number of connections |
| GWLB | Putting security appliances such as firewalls in the path |
| CLB | Previous generation. Do not create new ones |

If the ALB handles HTTPS, ACM issues and renews the certificate. Your application then sees the address of the ALB, not the user. The original address is in the `X-Forwarded-For` header.

```yaml
server:
  forward-headers-strategy: framework
```

This is safe only when nothing but the ALB can reach the server. Otherwise, anyone can send a fake header.

## 3. Security groups: who may come in

I wrote that a security group "can block traffic". In fact it has only allow rules, and everything else is denied. To block a particular address, use a network ACL or WAF.

The best thing about security groups is that a rule can name another security group where you would normally write an IP address.

```text
alb-sg   inbound 443   ← 0.0.0.0/0
app-sg   inbound 8080  ← alb-sg
db-sg    inbound 3306  ← app-sg
```

The rules stay the same when servers are added or addresses change. Only the application can reach the database, and only the ALB can reach the application.

You do not need to open port 22 for SSH either. Session Manager, part of Systems Manager, connects without any inbound port and can keep a record.

## 4. Auto Scaling: keeping the right number

You set a minimum, a maximum and a desired count, and it adds or removes servers within that range. Target tracking is the easiest way to begin. You give it a goal, such as keeping average CPU at 50%.

One thing has changed since my notes. Accounts created on or after 1 October 2024 cannot create new **launch configurations**. Use **launch templates**.

Health checks are easy to overlook.

- By default, Auto Scaling only checks whether the EC2 instance is running.
- If the application hangs but the server is on, it looks healthy.
- Turn on ELB health checks as well, so that servers that do not respond are replaced.

Think about start-up time too. If booting and starting Spring takes three minutes, the existing servers must survive a sudden rush for those three minutes. For a planned event, add servers in advance.

## Why deployments cause errors

If a request is cut off while a server is being removed or replaced, the user sees a 502 or 504. Two things have to work together.

1. The ALB stops sending new requests to the server and waits for existing ones to finish. This is the deregistration delay of the target group, 300 seconds by default.
2. The application must finish its work after receiving the stop signal.

```yaml
server:
  shutdown: graceful
spring:
  lifecycle:
    timeout-per-shutdown-phase: 30s
```

## Where to look first

| Symptom | Check first |
| --- | --- |
| The domain is not found | `dig`, the Route 53 record, name server delegation |
| The connection hangs and times out | Security groups, the subnet's route table |
| 502 | The application is down, closed the connection early, or has a shorter keep-alive than the ALB |
| 503 | No server registered in the target group |
| 504 | The application or database is too slow |

Once you know which part of the path a symptom points to, the search gets much shorter.

For the basics of redundancy and health checks, see [One server can fail. The service should not.](./load-balancing-and-redundancy)

## References

- [Elastic Load Balancing: troubleshooting](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-troubleshooting.html)
- [Auto Scaling: launch configurations](https://docs.aws.amazon.com/autoscaling/latest/userguide/LaunchConfiguration.html)
