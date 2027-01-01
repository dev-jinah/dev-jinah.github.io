---
title: "Two kinds of Wireshark filter, and the != that goes wrong"
description: "Capture filters and display filters use different syntax. I tested why a condition meant to exclude an address excludes nothing."
category: infra
date: 2017-07-01
updated: 2027-01-01
period: half
---

Start Wireshark and hundreds of packets go by every second. You need a filter, but there are two kinds with different syntax. My old notes listed them side by side, which confused me for a long time.

## Capture filters: what to keep

You set this before you start. Packets that do not match are never saved.

```text
host 192.0.2.10
tcp port 80
host 192.0.2.10 and tcp port 80
src host 192.0.2.20 and not dst net 198.51.100.0/24
```

It is the same syntax as `tcpdump`. If you do not give a direction, it matches both sender and receiver.

Files stay small, but you cannot look at what you did not keep. If you do not know the cause yet, capture broadly.

## Display filters: what to show

These choose from what you have already captured. You can change them at any time.

```text
ip.addr == 192.0.2.10
tcp.port == 80
ip.src == 192.0.2.10 and tcp.dstport == 443
tcp.port in {80, 443}
http.request.method == "POST"
```

Names joined with dots and `==` mean it is a display filter. Put `ip.addr == ...` in the capture filter box and it turns red and will not start.

## The address that will not go away

You want to hide everything to and from `192.0.2.10`. My notes had this example.

```text
ip.src != 192.0.2.10 or ip.dst != 192.0.2.10
```

It means "not the sender, or not the receiver." A packet sent by `192.0.2.10` has someone else as its receiver, so it matches. In the end almost everything gets through.

I tried it on four packets, two involving `192.0.2.10` and two that did not. The condition above showed all four. Each of these showed only the two I wanted.

```text
!(ip.addr == 192.0.2.10)
ip.src != 192.0.2.10 and ip.dst != 192.0.2.10
```

I recommend the first. It reads just like the request: leave out anything with this address in it.

What `ip.addr != 192.0.2.10` means depends on the version. Up to 3.4 it behaved like the faulty condition above. [Since 3.6](https://blog.wireshark.org/2022/10/whats-new-in-wireshark-4-0/) it excludes the address as you would expect. If your result does not match an older article, check your version.

## Where to look first

```text
tcp.flags.syn == 1 and tcp.flags.ack == 0
tcp.flags.reset == 1
tcp.analysis.retransmission
```

- The first shows attempts to open a connection. If these go out again and again with no answer, something in between is dropping them.
- The second shows a connection being refused or cut. Look at which side sent it.
- The third shows packets sent again. Many of them mean that data is being lost on the way.

To follow a single connection, right-click a packet and choose Follow, then TCP Stream.

## Capture on a server and look at it later

```bash
tcpdump -i eth0 -w sample.pcap 'host 192.0.2.10 and tcp port 443'
```

A server has no screen, so capture with `tcpdump` and open the file in Wireshark on your own machine.

With encrypted traffic you see addresses and times but not the content. Without encryption, passwords and cookies are in the file as plain text. Use this only on networks you manage or have permission to inspect, and delete the files when you are done.
