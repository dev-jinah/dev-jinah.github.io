---
title: "etcd에서 키를 한꺼번에 읽다가 한계를 만났을 때"
description: "접두사로 전부 가져오는 조회는 데이터가 늘면 어느 날 실패한다. 나눠서 읽고, 바뀐 것만 받고, 저장할 것을 줄이는 방법."
category: database
date: 2024-01-01
updated: 2027-01-01
period: half
---

장비 목록을 etcd에 두고 `/devices/`로 시작하는 키를 모두 읽는다고 하자. 장비가 백 대일 때는 아무 문제가 없다. 만 대가 되면 응답이 너무 커서 예외가 난다. 코드는 그대로인데 데이터가 한계를 넘은 것이다.

## 어디서 막히나

etcd는 gRPC로 통신한다. 받는 쪽의 메시지 크기에는 기본 한도가 있어 응답이 이보다 크면 클라이언트가 거부한다. 한도를 늘리면 당장은 지나가지만 몇 달 뒤에 같은 일이 생긴다. 큰 응답을 만드는 동안 etcd 서버의 메모리도 많이 쓴다.

지금 몇 개인지부터 확인한다.

```bash
etcdctl get /devices/ --prefix --count-only --write-out=fields
```

## 나눠서 읽기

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

- **마지막 키 바로 다음부터** 이어 읽는다. 키 끝에 0바이트를 붙이면 그 키의 다음 자리가 된다.
- **첫 페이지의 리비전을 고정한다.** 읽는 동안 데이터가 바뀌어도 한 시점의 목록을 얻는다. 리비전이 0이면 최신을 뜻한다.
- 읽는 데 오래 걸리면 그 리비전이 정리돼 오류가 날 수 있다. 그때는 처음부터 다시 읽는다.

jetcd의 메서드 이름은 버전에 따라 조금 다르다.

## 매번 전부 읽지 않기

10초마다 전체를 읽는 서버가 열 대라면 거의 바뀌지 않는 목록을 하루에 8만 번 넘게 읽는 셈이다. 처음에 한 번 읽고 그다음부터는 `watch`로 바뀐 것만 받는다.

`watch`는 끊어질 수 있다. 다시 연결할 때는 마지막으로 본 리비전부터 이어 받고, 그것도 안 되면 전체를 다시 읽는다. 하루에 한 번쯤은 전체와 맞춰 보는 편이 안전하다.

## 값을 줄이기

필요한 것이 키 목록뿐이라면 `withKeysOnly`로 값을 뺀다. 개수만 필요하면 `withCountOnly`를 쓴다.

장비 하나의 정보가 크다면 자주 보는 상태와 드물게 보는 상세를 다른 키에 나눈다.

## etcd에 둘 데이터인가

etcd는 설정과 리더 선출처럼 작고 중요한 데이터를 위한 저장소다. 검색이 필요하거나 계속 늘어나는 목록이라면 DB가 어울린다. etcd에는 "지금 살아 있는가"만 두고 나머지는 DB에 두는 식으로 나눌 수 있다. 다른 저장소와의 차이는 [etcd와 Redis](./etcd-vs-redis)에 적었다.

## 미리 아는 방법

개수와 응답 크기를 지표로 남긴다. 한도의 절반을 넘으면 알린다. 이런 문제는 늘 데이터를 더 추가해야 하는 바쁜 날에 터진다.
