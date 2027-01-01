---
title: "Too many AWS services? Start with one web application"
description: "My 2023 notes were a list of service names. I redrew them around a single web application and marked what has disappeared since."
category: infra
date: 2023-02-04
updated: 2027-01-01
origin: ["https://it1jina.tistory.com/245", "https://it1jina.tistory.com/246", "https://it1jina.tistory.com/247", "https://it1jina.tistory.com/248", "https://it1jina.tistory.com/258", "https://it1jina.tistory.com/278"]
---

When I studied AWS in February 2023, I wrote down a lot of names. EC2, S3, RDS, Route 53, Kinesis, EMR and so on. Reading them again, very little sticks, because nothing says how they fit together.

So I drew them again around one web application.

## The path of a request

```text
user
  → Route 53        finds the address
  → CloudFront      serves static files from nearby
  → ALB             picks a server
  → EC2 or ECS      runs the application
      → RDS         orders, members and so on
      → ElastiCache data that is read often
      → S3          images and files
      → SQS         work to do later
```

For a beginner, these nine are enough. Look up the rest when you need them.

## What the cloud does for you

My notes list five advantages: access from anywhere, scaling, cost, security and reliability. They are true, with conditions.

| My notes | What I would add |
| --- | --- |
| Pay for what you use | Anything you forgot to turn off counts as used |
| It scales | More servers do not help if the database cannot keep up |
| It is secure | Your data and permissions are still your job |
| It survives failures | Only if you spread it across availability zones |

## Regions and availability zones

- **Region:** a separate location such as Seoul or Tokyo. Choose by distance to users, legal requirements and price.
- **Availability zone (AZ):** a group of data centres inside a region with its own power and network.

In my notes I translated AZ with the same Korean word as "region", which mixed the two up. If you run two servers in the same AZ, a problem there can take down both.

## Where to keep data

| Data | Service |
| --- | --- |
| Related records that need transactions | RDS, Aurora |
| Very large, read quickly by key | DynamoDB |
| Kept for a short time, read often | ElastiCache |
| Files | S3 |
| Collected over time for analysis | S3 with Athena, Redshift |

One of my posts puts DynamoDB and ElastiCache under storage. Calling them a database and a cache makes them easier to understand.

## What has changed since

Some services in my notes are no longer a place to start.

- **Elastic Transcoder** was shut down on 13 November 2025. Use MediaConvert for video.
- **CloudSearch** stopped taking new customers in 2024. AWS explains how to move to OpenSearch Service.
- **Public IPv4 addresses** have cost $0.005 per hour each since February 2024, or about $3.65 a month. Giving every server a public address now has a price.

I left out market share figures, since they change every year.

## Protect your wallet first

1. Turn on MFA for the root user.
2. Set a budget in AWS Budgets and get alerts.
3. Delete everything after practice. Load balancers, NAT gateways and EBS volumes keep costing money after the server is off.

A budget alert does not stop you from spending. It only tells you, and it can arrive hours late.

## Read next

- [Choosing EC2 instances and storage](./choosing-ec2-and-storage)
- [How a request reaches your server](./request-path-on-aws)
- [CDNs and the edge](./cdn-and-edge)
- [Your first day with an AWS account](./aws-account-security)
- [From console clicks to code](./aws-provisioning-with-code)

## References

- [AWS: End of support for Elastic Transcoder](https://aws.amazon.com/blogs/media/support-for-amazon-elastic-transcoder-ending-soon)
- [AWS: Public IPv4 address charge](https://aws.amazon.com/blogs/aws/new-aws-public-ipv4-address-charge-public-ip-insights)
