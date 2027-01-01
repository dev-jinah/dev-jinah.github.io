---
title: "Choosing EC2 instances and storage, from m7g.large to gp3"
description: "How to read instance names, and when to use EBS, instance store or S3 for a web application."
category: infra
date: 2023-02-05
updated: 2027-01-01
origin: ["https://it1jina.tistory.com/249", "https://it1jina.tistory.com/250", "https://it1jina.tistory.com/251", "https://it1jina.tistory.com/266"]
---

My 2023 notes describe five kinds of EC2 instance at length: general purpose, compute optimised, memory optimised, accelerated computing and storage optimised. What they never mention is a name like `m7g.large`, which is what you actually see in the console.

## Reading the name

```text
m 7 g . large
│ │ │    └ size
│ │ └ processor (g: Graviton, i: Intel, a: AMD)
│ └ generation
└ family
```

| Family | In my notes | Good for |
| --- | --- | --- |
| t, m | General purpose | Web servers, small services |
| c | Compute optimised | Image conversion, heavy batch jobs |
| r, x | Memory optimised | Large caches, databases |
| g, p | Accelerated computing | Graphics, machine learning |
| i, d | Storage optimised | Distributed storage with heavy disk use |

Within a family, a higher generation usually gives you more for the price.

The `g` means Graviton, an ARM processor. Most pure Java applications run on it unchanged. If you use native libraries or ship Docker images, check that arm64 versions exist.

## The catch with t instances

A t instance saves up credits while its CPU is quiet and spends them when it is busy. That is great for a development server and wrong for one that is always busy.

- `t2` slows down when the credits run out.
- `t3` and later do not slow down by default, but may cost extra instead.

If a service becomes slow for no clear reason, look at `CPUCreditBalance` in CloudWatch.

## How to choose

1. Start with a small general purpose instance.
2. Send it traffic that looks like the real thing.
3. See which fills up first: CPU, memory, network or disk.
4. Change the family to match.

CloudWatch does not show memory by default. You need to install the agent. Java also uses memory outside the heap, so never give the heap all of the server's memory.

## Three kinds of storage

| | EBS | Instance store | S3 |
| --- | --- | --- | --- |
| Think of it as | A disk you can detach | A disk fixed in the server | A file warehouse on the network |
| When the server stops | Data stays | Data is gone | Not affected |
| Shared by several servers | Usually not | No | Yes |
| Use it for | OS, databases | Temporary files, caches | Images, backups, logs |

My notes say that EBS data is "kept without loss." That needs some conditions.

- A volume lives in one availability zone. You cannot attach it directly to a server in another.
- By default, the root volume is deleted when the instance is terminated.
- A file deleted by mistake does not come back. Take snapshots regularly.

## From gp2 to gp3

If you follow an old tutorial, you may still create a gp2 volume.

| | gp2 | gp3 |
| --- | --- | --- |
| Performance | Grows with size (3 IOPS per GiB) | Starts at 3,000 IOPS at any size |
| To go faster | Add capacity | Raise IOPS and throughput on their own |
| Price per GB | Baseline | Up to 20% lower |

Since September 2025, one gp3 volume can go up to 64 TiB and 80,000 IOPS. You can change the volume type while the server is running.

## Put images in S3

Saving images on a server's disk becomes a problem as soon as you add a second server, because only one of them has the file.

You can also let the browser upload directly, without passing the file through your application. The server only creates a short-lived address.

```java
PutObjectRequest object = PutObjectRequest.builder()
        .bucket("example-images")
        .key("products/" + UUID.randomUUID() + ".jpg")
        .contentType("image/jpeg")
        .build();

PresignedPutObjectRequest presigned = presigner.presignPutObject(r -> r
        .signatureDuration(Duration.ofMinutes(5))
        .putObjectRequest(object));

return presigned.url().toString();
```

Do not make the bucket public. Since April 2023, new buckets block public access by default. To show the images to users, put [CloudFront](./cdn-and-edge) in front.

## References

- [Amazon EC2 instance types](https://aws.amazon.com/ec2/instance-types/)
- [Amazon EBS general purpose volumes](https://aws.amazon.com/ebs/general-purpose/)
- [Higher limits for gp3 volumes](https://aws.amazon.com/about-aws/whats-new/2025/09/amazon-ebs-size-provisioned-performance-gp3-volumes)
