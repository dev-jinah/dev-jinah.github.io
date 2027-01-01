---
title: "Hitting the limit when you read many keys from etcd"
description: "Fetching everything under a prefix works until the data grows. Read in pages, watch for changes, and store less."
category: database
date: 2024-01-01
updated: 2027-01-01
period: half
---

Suppose you keep a list of devices in etcd and read every key that starts with `/devices/`. With a hundred devices, all is well. With ten thousand, the response is too large and you get an exception. The code has not changed. The data has simply passed a limit.

## Where it stops

etcd talks over gRPC. The receiving side has a default maximum message size and refuses anything larger. Raising it gets you through today, and the same thing happens again in a few months. The etcd server also needs a lot of memory to build such a response.

First find out how many keys there are.

```bash
etcdctl get /devices/ --prefix --count-only --write-out=fields
```

## Read in pages

```java
ByteSequence prefix = ByteSequence.from("/devices/", UTF_8);
ByteSequence end = OptionsUtil.prefixEndOf(prefix);
ByteSequence next = prefix;
long revision = 0;

while (true) {
    GetResponse page = kv.get(next, GetOption.builder()
            .withRange(end)
            .withLimit(500)
            .withRevision(revision)
            .build()).get(3, TimeUnit.SECONDS);

    page.getKvs().forEach(this::handle);
    if (!page.isMore()) {
        break;
    }
    revision = page.getHeader().getRevision();
    ByteSequence last = page.getKvs().get(page.getKvs().size() - 1).getKey();
    next = last.concat(ByteSequence.from(new byte[] {0}));
}
```

- **Continue just after the last key.** Adding a zero byte to a key gives the next possible position.
- **Fix the revision of the first page.** You get the list as it was at one moment, even if data changes while you read. Revision 0 means the latest.
- If reading takes too long, that revision may be compacted and you get an error. Start again from the beginning.

Method names in jetcd differ slightly between versions.

## Do not read everything every time

If ten servers read the full list every ten seconds, that is more than 80,000 reads a day of something that hardly changes. Read it once, then use `watch` to receive only the changes.

A watch can break. When you reconnect, continue from the last revision you saw, and if that fails, read everything again. Comparing with the full list once a day is a sensible safety net.

## Ask for less

If you only need the keys, use `withKeysOnly` and skip the values. If you only need the number, use `withCountOnly`.

If each device has a lot of data, keep the status you read often and the details you rarely need under separate keys.

## Does it belong in etcd?

etcd is made for small, important data such as configuration and leader election. A list that keeps growing, or that you want to search, belongs in a database. You could keep only "is it alive?" in etcd and the rest elsewhere. I compare the options in [etcd and Redis](./etcd-vs-redis).

## Know before it happens

Record the number of keys and the response size as metrics, and alert at half the limit. Problems like this always arrive on the busy day when you need to add more data.
