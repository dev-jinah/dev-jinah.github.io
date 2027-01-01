---
title: "Networking basics, and the day my ping never arrived"
description: "Ethernet, ARP, routing, VLANs and DHCP. I go back to an exercise that failed in 2016 and list what I should have checked."
category: security
date: 2016-07-26
updated: 2027-01-01
origin: ["https://it1jina.tistory.com/87", "https://it1jina.tistory.com/88", "https://it1jina.tistory.com/104", "https://it1jina.tistory.com/105", "https://it1jina.tistory.com/106", "https://it1jina.tistory.com/107", "https://it1jina.tistory.com/108", "https://it1jina.tistory.com/130"]
---

From late July 2016 I spent two weeks on networking. I connected virtual routers and switches in GNS3 and watched the packets in Wireshark. My notes for 5 August end like this.

> I can draw the diagram, but I failed to connect the machines and ping between them.

This post goes through what I should have checked that day.

## Inside one network: Ethernet and ARP

Devices on the same network send frames to each other's MAC addresses. We usually know only the IP address, so the device has to ask for the MAC address first. That is what ARP does.

```text
PC A: "Who has 192.168.1.3? Tell me your MAC address."  (to everyone)
PC B: "That's me. 00:11:22:33:44:55."                   (to A only)
```

The answer is kept for a while.

```bash
ip neigh        # Linux
arp -a          # Windows, macOS
```

A hub sends everything to every port. A switch remembers which MAC address is on which port and sends frames only where they are needed.

## To another network: routers and the default route

If the destination is outside your network, the packet goes to a router. The router picks the most specific match in its routing table. If nothing matches, it uses the default route.

```bash
ip route
# default via 192.168.1.1 dev eth0
# 192.168.1.0/24 dev eth0
```

My notes say, "If the network fails, look at the routing table!" That is still good advice.

## VLANs

A VLAN splits one switch into several networks. Devices in different VLANs cannot talk directly, even on the same switch. They need a router or a layer 3 switch in between.

This is my configuration from class in a more current form. I had used a range of real public addresses, which may belong to someone else. Use private addresses for practice.

```text
ip routing

vlan 10
 name left
vlan 20
 name right

interface GigabitEthernet1/0/1
 switchport mode access
 switchport access vlan 10

interface GigabitEthernet1/0/2
 switchport mode access
 switchport access vlan 20

interface vlan 10
 ip address 192.168.10.1 255.255.255.0
 no shutdown

interface vlan 20
 ip address 192.168.20.1 255.255.255.0
 no shutdown
```

## What to check when ping fails

I did not keep the full configuration, so I cannot say for certain what was wrong. Checking in this order would probably have found it.

1. **Cable and port:** is the interface up? `show interfaces status`
2. **VLAN:** is the port in the right one? `show vlan brief`
3. **The gateway:** can the PC ping its own gateway?
4. **PC settings:** are the IP address, subnet mask and gateway correct?
5. **Routing:** is `ip routing` on? Does `show ip route` list both networks?
6. **The way back:** does the other PC have the right gateway?
7. **Firewall:** is Windows blocking the ping?

Beginners most often miss numbers 5 and 6. A ping needs a path there and a path back.

## Why does DHCP take four steps?

In September I wrote, "Why did they make it so complicated?"

```text
Discover: Is there a server that can give me an address?  (to everyone)
Offer:    Would you like this one?
Request:  I'll take the address from that server.         (to everyone)
Ack:      It's yours.
```

The reason is that there may be more than one DHCP server. Because the request goes to everyone, the servers that were not chosen can take back the addresses they offered.

Discover is a broadcast, so it does not cross a router. With several networks, a **DHCP relay** on the router forwards the request.

```text
interface vlan 10
 ip helper-address 192.168.100.5
```

## The same questions in the cloud

In the cloud you rarely touch a router. But when you cannot reach a server on AWS, the questions are the same. Is the subnet right? Is there a route? Is a security group blocking it? Only the names are different.

This post began with one line about something that failed. Writing those down means you can come back and solve them.
