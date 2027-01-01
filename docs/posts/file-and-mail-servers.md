---
title: "FTP, NFS, 메일 서버 실습을 지금 다시 한다면"
description: "동작하는 데만 집중했던 파일 공유와 메일 서버 설정을 안전한 방식으로 바꿔 본다."
category: security
date: 2016-07-07
updated: 2027-01-01
origin: ["https://it1jina.tistory.com/23", "https://it1jina.tistory.com/25", "https://it1jina.tistory.com/26", "https://it1jina.tistory.com/29", "https://it1jina.tistory.com/89"]
---

DNS 다음으로 만든 것은 파일 서버와 메일 서버였다. 두 회사가 서로 메일을 주고받게 해 보고, 여러 FTP 서버가 파일을 따로 들고 있는 불편을 NFS로 풀어 보기도 했다.

필기의 기준은 하나였다. 되느냐 안 되느냐. 지금은 그다음 질문도 한다. 누가 접근할 수 있는가?

## FTP에서 SFTP로

FTP는 아이디와 비밀번호, 파일 내용을 모두 평문으로 보낸다. 같은 네트워크에서 패킷을 보면 그대로 읽힌다. 제어와 데이터에 다른 연결을 써서 방화벽 설정도 까다롭다.

SSH가 깔린 서버라면 SFTP를 바로 쓸 수 있다. 업로드만 하는 계정은 이렇게 가둔다.

```text
Match Group sftpusers
    ChrootDirectory /srv/sftp/%u
    ForceCommand internal-sftp
    AllowTcpForwarding no
```

`ChrootDirectory`는 root가 소유하고 다른 사용자는 쓸 수 없어야 한다. 파일을 올릴 폴더는 그 안에 따로 만든다. 2016년에 `chroot_local_user=YES`로 홈 디렉터리를 벗어나지 못하게 했던 것과 같은 생각이다.

## NFS

FTP 서버가 늘어나면 같은 파일을 서버마다 복사해야 한다. 파일 서버 하나를 두고 NFS로 공유하면 한 곳만 관리하면 된다. 이 구조는 지금도 유효하다.

문제는 설정이었다.

```text
/userdir 192.168.232.110(rw,no_root_squash,sync)
```

`no_root_squash`는 클라이언트의 root를 서버에서도 root로 인정한다. 클라이언트 한 대가 뚫리면 공유 폴더에서 root 권한을 쓸 수 있다. 기본값인 `root_squash`를 그대로 두는 편이 안전하다.

```text
/srv/shared 10.0.1.20(rw,sync,root_squash) 10.0.1.21(ro,sync,root_squash)
```

필기에는 NFS용 포트를 여러 개 고정하는 설정도 길게 적혀 있다. NFSv4는 TCP 2049번 하나로 동작해서 방화벽 규칙이 훨씬 단순하다.

## 메일

Sendmail 실습의 고비는 외부에서 메일을 받지 못하는 것이었다. 기본 설정이 자기 자신(127.0.0.1)에게 온 연결만 받기 때문이다. 그래서 모든 주소에서 받도록 바꿨다.

여기까지는 메일 서버로서 필요한 일이다. 다만 아무나 내 서버를 거쳐 다른 곳으로 메일을 보낼 수 있으면 **오픈 릴레이**가 되어 스팸 발송에 쓰인다. 외부로 보내는 것은 인증한 사용자에게만 허용해야 한다.

요즘은 서버를 잘 세워도 그것만으로 메일이 도착하지 않는다. 받는 쪽이 보낸 사람을 확인하기 때문이다.

| 설정 | 확인하는 것 |
| --- | --- |
| SPF | 이 서버가 우리 도메인으로 보내도 되는가 |
| DKIM | 메일이 중간에 바뀌지 않았는가 |
| DMARC | 확인에 실패한 메일을 어떻게 할 것인가 |

세 가지 모두 DNS에 TXT 레코드로 넣는다. 앞서 배운 DNS가 여기서 이어진다.

```text
example.com.         TXT "v=spf1 ip4:192.0.2.10 -all"
_dmarc.example.com.  TXT "v=DMARC1; p=quarantine; rua=mailto:dmarc@example.com"
```

대량 메일이라면 직접 서버를 운영하기보다 전문 발송 서비스를 쓰는 편이 현실적이다. 발송 평판을 쌓고 지키는 일이 서버를 세우는 일보다 어렵다.

## 정리

| 2016년 실습 | 지금 고른다면 |
| --- | --- |
| 익명 FTP, 권한 777 | SFTP, 키 로그인, 전용 폴더 |
| NFS `no_root_squash` | NFSv4, `root_squash`, 허용 IP 제한 |
| Sendmail 직접 운영 | 발송 서비스와 SPF, DKIM, DMARC |

먼저 동작하게 만들고, 그다음에는 누가 접근할 수 있는지 확인한다. 2016년 필기에는 두 번째 단계가 빠져 있었다.
