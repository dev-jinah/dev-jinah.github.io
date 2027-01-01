---
title: "ping이 안 갔던 날의 네트워크 필기 다시 보기"
description: "이더넷과 ARP부터 라우터, VLAN, DHCP까지. 2016년에 실패로 끝난 VLAN 실습을 지금 다시 점검한다."
category: security
date: 2016-07-26
updated: 2027-01-01
origin: ["https://it1jina.tistory.com/87", "https://it1jina.tistory.com/88", "https://it1jina.tistory.com/104", "https://it1jina.tistory.com/105", "https://it1jina.tistory.com/106", "https://it1jina.tistory.com/107", "https://it1jina.tistory.com/108", "https://it1jina.tistory.com/130"]
---

2016년 7월 말부터 2주 동안은 네트워크를 배웠다. GNS3로 가상 라우터와 스위치를 연결하고 Wireshark로 패킷을 들여다봤다. 8월 5일 필기는 이렇게 끝난다.

> 그림은 그릴 수 있지만, 명령어와 함께 서로에게 ping을 주어 연결하는 방법은 실패했다.

그날 무엇을 확인해야 했는지 차근차근 짚어 본다.

## 같은 네트워크 안에서: 이더넷과 ARP

같은 네트워크에 있는 장비끼리는 MAC 주소로 프레임을 주고받는다. 우리가 아는 것은 IP 주소뿐이라 먼저 MAC 주소를 물어봐야 한다. 그 일을 ARP가 한다.

```text
PC A: "192.168.1.3 누구세요? MAC 주소를 알려 주세요." (모두에게)
PC B: "저예요. 00:11:22:33:44:55입니다."            (A에게만)
```

받은 답은 잠시 저장해 둔다.

```bash
ip neigh        # 리눅스
arp -a          # 윈도우, macOS
```

허브는 받은 신호를 모든 포트로 내보낸다. 스위치는 어느 포트에 어떤 MAC 주소가 있는지 기억해 두고 필요한 곳으로만 보낸다.

## 다른 네트워크로: 라우터와 기본 경로

목적지가 내 네트워크 밖이면 라우터로 보낸다. 라우터는 라우팅 테이블에서 가장 구체적으로 맞는 경로를 고르고, 맞는 것이 없으면 기본 경로로 보낸다.

```bash
ip route
# default via 192.168.1.1 dev eth0
# 192.168.1.0/24 dev eth0
```

필기에 적힌 "네트워크 안 될 때 라우팅 테이블 보기!"는 지금도 맞는 말이다.

## VLAN

VLAN은 스위치 하나를 여러 개의 네트워크로 나눈다. VLAN이 다르면 같은 스위치에 꽂혀 있어도 직접 통신할 수 없고, L3 스위치나 라우터를 거쳐야 한다.

당시 설정을 지금 방식으로 정리하면 이렇다. 실습에서는 실제 공인 IP 대역을 썼는데, 남의 주소일 수 있으니 사설 IP를 써야 한다.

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

## ping이 안 갈 때 확인할 순서

왜 실패했는지 그날의 설정이 모두 남아 있지는 않아 단정할 수 없다. 다만 이 순서로 봤다면 찾을 수 있었을 것이다.

1. **케이블과 포트**: 인터페이스가 up인가? `show interfaces status`
2. **VLAN**: 포트가 맞는 VLAN에 들어 있는가? `show vlan brief`
3. **게이트웨이로 ping**: PC에서 자기 게이트웨이까지 가는가?
4. **PC 설정**: IP, 서브넷 마스크, 게이트웨이가 맞는가?
5. **라우팅**: `ip routing`을 켰는가? `show ip route`에 두 네트워크가 모두 있는가?
6. **돌아오는 길**: 상대 PC의 게이트웨이도 맞는가?
7. **방화벽**: 윈도우 방화벽이 ping을 막고 있지 않은가?

초보자가 가장 자주 놓치는 것은 5번과 6번이다. ping은 가는 길과 오는 길이 모두 있어야 성공한다.

## DHCP는 왜 네 단계일까

9월 필기에는 "왜 복잡하게 4단계로 만들었을까?"라는 질문이 있다.

```text
Discover: IP 주소를 나눠 줄 서버 있나요?   (모두에게)
Offer:    이 주소를 쓰시겠어요?
Request:  그 서버가 준 주소를 쓸게요.      (모두에게)
Ack:      그렇게 하세요.
```

DHCP 서버가 여러 대일 수 있기 때문이다. Request를 모두에게 보내면, 선택되지 않은 서버는 제안했던 주소를 거둬들일 수 있다.

Discover는 브로드캐스트라 라우터를 넘지 못한다. 네트워크가 여러 개라면 라우터가 요청을 대신 전달하는 **DHCP 릴레이**를 쓴다.

```text
interface vlan 10
 ip helper-address 192.168.100.5
```

## 클라우드에서도 같은 질문

클라우드에서는 라우터를 직접 만질 일이 드물다. 그래도 AWS에서 서버에 접속이 안 될 때 보는 것은 같다. 서브넷은 맞는가, 라우팅 테이블에 경로가 있는가, 보안 그룹이 막고 있는가. 이름만 바뀐 셈이다.

이 글은 실패했다고 적은 한 줄에서 시작했다. 안 된 것도 기록해 두면 나중에 다시 풀어 볼 수 있다.
