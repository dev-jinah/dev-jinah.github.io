---
title: "From VMware to containers and the cloud"
description: "I learned virtualisation by running CentOS on a Windows PC. Here is how that leads to IaaS, containers and serverless."
category: infra
date: 2016-07-06
updated: 2027-01-01
origin: ["https://it1jina.tistory.com/21", "https://it1jina.tistory.com/22", "https://it1jina.tistory.com/86", "https://it1jina.tistory.com/87"]
---

Everything in my 2016 class ran on virtual machines. I installed VMware Workstation on Windows and ran several copies of CentOS inside it. Four DNS servers and a Kali machine for security exercises all lived on one PC.

The advantages I wrote down then are close to the reasons we use the cloud now. You make better use of hardware, create a machine quickly when you need it, and delete it when you do not.

## Two kinds of virtualisation

```text
hosted:      hardware → host OS → VMware Workstation → virtual machine
hypervisor:  hardware → hypervisor → virtual machine
```

The hosted kind is good for practising on your own PC. The hypervisor kind has fewer layers and is used for servers. VMware ESXi, Hyper-V and KVM belong here.

My notes describe the difference in a practical way. Close the VMware Workstation window and the virtual machine turns off. Close the Hyper-V window and it keeps running. It is easy to see which one suits a server.

## How much do you hand over?

I also learned about IaaS, PaaS and SaaS that day.

| | What you manage | Example |
| --- | --- | --- |
| IaaS | OS, runtime, application, data | EC2 |
| PaaS | Application, data | Elastic Beanstalk |
| SaaS | Data and user settings | An email service |

The more convenient it gets, the less you can decide for yourself. At every level, your data and who can access it remain your responsibility. That is why so many cloud incidents come down to a wrong setting.

## What came later

### Containers

A virtual machine has its own full operating system. A container shares the host's kernel and packages only the application and its libraries.

| | Virtual machine | Container |
| --- | --- | --- |
| Start time | Tens of seconds to minutes | Usually a few seconds or less |
| Size | Gigabytes | Tens to hundreds of megabytes |
| Isolation | Strong | Weaker, because the kernel is shared |

To build four DNS servers in 2016, I prepared four CentOS machines and changed each MAC address by hand. Now one file can describe the same kind of lab.

```yaml
services:
  dns:
    image: ubuntu/bind9
    volumes:
      - ./named.conf:/etc/bind/named.conf:ro
  web:
    image: nginx
    depends_on: [dns]
```

You do not have to choose one or the other. In the cloud, containers usually run on virtual machines.

### Infrastructure as code

A server built by clicking through a console is hard to build again in exactly the same way. Describe it with a tool such as Terraform, and you have a record of who changed what. You can also recreate it as often as you like.

### Serverless

You upload the code and never see a server. It suits jobs that run now and then. For long batches or services with constant traffic, check the cost and the time limits first.

## Which one to choose

- **Virtual machines** to move an existing program with few changes
- **Containers** if you deploy often and run several copies
- **Serverless** for short jobs that run occasionally
- **SaaS** for anything you have no reason to run yourself

Newer is not always better. Bring Kubernetes to a small service, and you may spend more time looking after Kubernetes than the service.

## Why virtual machines still matter

For learning security, you need an isolated place to practise. You can take a snapshot, break everything, and go back. Virtual machines are the reason I could make so many mistakes safely in 2016.
