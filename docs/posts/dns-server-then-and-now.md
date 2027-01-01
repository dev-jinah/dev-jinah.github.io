---
title: "DNS 서버를 직접 세워 보며 배운 것, 그리고 그때 열어 둔 문"
description: "BIND로 루트부터 내 도메인까지 만들어 본 실습을 다시 읽었다. 누구나 쓸 수 있게 열어 둔 설정이 왜 위험한지 이제 안다."
category: security
date: 2016-07-04
updated: 2027-01-01
origin: ["https://it1jina.tistory.com/15", "https://it1jina.tistory.com/16", "https://it1jina.tistory.com/17", "https://it1jina.tistory.com/18", "https://it1jina.tistory.com/19", "https://it1jina.tistory.com/20", "https://it1jina.tistory.com/75", "https://it1jina.tistory.com/123"]
---

2016년 7월 첫 주에는 DNS 서버를 여러 대 만들었다. 가상 머신으로 루트(`.`), `com.`, 내 도메인, 캐시 서버를 각각 세우고 서로 연결하는 실습이었다. 같은 작업을 복습한 글도 따로 있을 만큼 여러 번 반복했다.

덕분에 도메인 이름이 어떻게 IP 주소로 바뀌는지를 그림이 아니라 설정 파일로 익혔다.

## 이름을 찾는 순서

```text
내 PC → 캐시 DNS 서버
         ├─ 루트 서버:    "com은 어디에 물어볼까?"
         ├─ com 서버:     "example.com은 어디에 물어볼까?"
         └─ example.com:  "www의 주소는 이것이다"
```

각 단계는 답 전체를 알지 못한다. 다음에 물어볼 곳만 안다. 이것을 위임이라고 한다. 캐시 서버는 받은 답을 TTL 동안 기억해 두었다가 다시 쓴다.

지금은 `dig`로 이 과정을 바로 볼 수 있다.

```bash
dig +trace www.example.com
```

## 레코드

| 종류 | 역할 |
| --- | --- |
| A, AAAA | 이름을 IPv4, IPv6 주소로 연결 |
| CNAME | 다른 이름의 별명 |
| NS | 이 영역을 맡은 서버 |
| MX | 메일을 받을 서버 |
| TXT | 도메인 소유 확인, SPF 같은 정책 |
| SOA | 영역의 기본 정보와 일련번호 |

존 파일을 고치고 SOA의 일련번호를 올리지 않으면 보조 서버가 바뀐 내용을 가져가지 않는다. 지금도 자주 하는 실수다.

## 그때 열어 둔 설정

실습 때 쓴 `named.conf`에는 이런 줄이 있다.

```text
allow-query       { localhost; any; };
allow-query-cache { localhost; any; };
recursion yes;
```

누구의 질문이든 대신 찾아 주겠다는 뜻이다. 실습실에서는 편했지만 인터넷에 이렇게 내놓으면 **오픈 리졸버**가 된다. 공격자가 피해자의 주소로 속여 질문을 보내면, 질문보다 훨씬 큰 답이 피해자에게 몰려간다. DNS 증폭 공격에 내 서버가 쓰이는 것이다.

역할을 나누면 막을 수 있다.

```text
// 내 도메인만 답하는 서버
options {
    recursion no;
    allow-transfer { 192.0.2.53; };   // 보조 서버만
};
```

```text
// 내부 사용자를 위한 캐시 서버
acl internal { 10.0.0.0/8; };
options {
    recursion yes;
    allow-recursion { internal; };
    allow-query-cache { internal; };
    dnssec-validation auto;
};
```

영역 전송도 보조 서버에만 허용해야 한다. 열어 두면 도메인에 등록된 서버 목록을 누구나 통째로 받아 갈 수 있다. 이 부분은 2016년 필기에도 `allow-transfer`로 잘 적혀 있었다.

## 지금 달라진 것

- **용어**: master와 slave 대신 primary와 secondary를 쓴다.
- **DNSSEC**: 필기에서는 꺼 두었다. 답이 중간에 바뀌지 않았는지 서명으로 확인하는 기능이라 지금은 검증을 켜 두는 것이 기본이다.
- **암호화**: 일반 DNS는 평문이다. DoT와 DoH를 쓰면 어떤 이름을 찾는지 중간에서 보기 어렵다.
- **512바이트 제한**: 예전에는 답이 512바이트를 넘으면 TCP로 다시 물었다. 지금은 EDNS로 더 큰 UDP 응답을 주고받는다. 그래도 TCP 53번은 영역 전송 말고도 필요하니 막으면 안 된다.
- **운영**: 공개 도메인은 Route 53 같은 관리형 서비스에 맡기는 경우가 많다. 그래도 위임, TTL, 레코드의 뜻은 똑같다.

## 도메인이 안 열릴 때

```bash
dig www.example.com              # 지금 쓰는 DNS의 답
dig @8.8.8.8 www.example.com     # 다른 DNS의 답
dig NS example.com               # 누가 맡고 있는지
```

두 답이 다르면 캐시나 전파를, 둘 다 없으면 위임과 존 설정을 의심한다. DNS 서버를 직접 세워 본 경험이 가장 쓸모 있는 순간이다.

## 참고 자료

- [BIND 9 Administrator Reference Manual](https://bind9.readthedocs.io/)
