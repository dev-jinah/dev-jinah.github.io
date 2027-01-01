---
title: "CentOS 6으로 배운 리눅스, 지금은 이렇게 쓴다"
description: "2016년 수업에서 적은 명령어와 서버 설정을 systemd 시대에 맞게 고쳤다. chmod 777과 비밀번호 1234도 함께 되돌아본다."
category: infra
date: 2016-07-01
updated: 2027-01-01
origin: ["https://it1jina.tistory.com/4", "https://it1jina.tistory.com/6", "https://it1jina.tistory.com/7", "https://it1jina.tistory.com/8", "https://it1jina.tistory.com/9", "https://it1jina.tistory.com/14", "https://it1jina.tistory.com/27", "https://it1jina.tistory.com/28", "https://it1jina.tistory.com/83", "https://it1jina.tistory.com/84", "https://it1jina.tistory.com/85", "https://it1jina.tistory.com/97"]
---

2016년 7월, 정보보안 수업은 리눅스 설치부터 시작했다. 첫 주 필기에는 `pwd`, `cd`, `ls`, `ln -s` 같은 명령어가 줄지어 있고, 그다음에는 서버를 세우고 방화벽을 여는 방법이 이어진다.

그때 쓴 CentOS 6은 2020년 11월 30일에 지원이 끝났다. CentOS Linux 7도 2024년 6월 30일에 종료됐다. 지금 새로 배운다면 Rocky Linux, AlmaLinux, Ubuntu LTS처럼 업데이트를 받을 수 있는 배포판을 골라야 한다.

## 그대로인 것과 바뀐 것

파일을 다루는 기본 명령어는 지금도 똑같다. 서비스와 네트워크를 다루는 방법은 많이 바뀌었다.

| 하려는 일 | 2016년 필기 | 지금 |
| --- | --- | --- |
| 서비스 시작 | `service named start` | `systemctl start named` |
| 부팅할 때 자동 시작 | `chkconfig nfs on` | `systemctl enable nfs-server` |
| 패키지 설치 | `yum install` | `dnf install` |
| 방화벽 열기 | `iptables -I INPUT ...` | `firewall-cmd --add-service=http` |
| IP 설정 | `ifcfg-eth0` 파일 수정 | `nmcli` |
| 재부팅 | `init 6` | `systemctl reboot` |
| 로그 보기 | `/var/log` 파일 | `journalctl -u 서비스이름` |
| 원격 접속 | `telnet` | `ssh` |

필기에는 telnet은 평문, SSH는 암호문이라고 적혀 있다. 지금은 비교할 필요도 없이 SSH를 쓰고, 비밀번호 대신 키로 로그인한다.

## 지금 보면 고치고 싶은 설정

### 권한을 777로 주기

FTP 디렉터리를 만들며 이렇게 적어 두었다.

```bash
chmod -R 777 /ftp/ftpuser
```

누구나 읽고 쓰고 실행할 수 있다는 뜻이다. 권한 오류는 사라지지만 공격자가 올린 파일도 실행될 수 있다. 소유자를 맞추고 필요한 만큼만 연다.

```bash
chown -R ftpuser:ftpuser /srv/ftpuser
chmod 750 /srv/ftpuser
```

### DB root 비밀번호를 1234로 두기

실습이라 편하게 정한 값이지만 이런 설정은 실서버까지 따라가기 쉽다. 애플리케이션에는 root를 주지 않고, 필요한 권한만 가진 계정을 따로 만든다.

```sql
CREATE USER 'shop_app'@'10.0.0.%' IDENTIFIED BY '길고 무작위인 값';
GRANT SELECT, INSERT, UPDATE ON shop.* TO 'shop_app'@'10.0.0.%';
```

### SELinux 끄기

설정이 막힐 때마다 `SELINUX=disabled`로 바꿨다. 끄면 당장은 되지만 무엇이 막혔는지는 알 수 없다. 먼저 `permissive`로 두고 로그를 확인한 다음 필요한 항목만 허용하는 편이 낫다.

```bash
ausearch -m AVC -ts recent
```

## 커널 파라미터

7월 말 필기에는 `sysctl`로 서버를 단단하게 만드는 설정이 있다. 지금도 쓸 만한 것을 골라 잘못 적힌 이름을 바로잡았다.

```ini
# 라우터로 쓰지 않는 서버
net.ipv4.ip_forward = 0
# SYN Flood 대비
net.ipv4.tcp_syncookies = 1
net.ipv4.tcp_max_syn_backlog = 1024
# 브로드캐스트 ping에 응답하지 않기
net.ipv4.icmp_echo_ignore_broadcasts = 1
# 경로를 바꾸려는 요청 무시
net.ipv4.conf.all.accept_redirects = 0
net.ipv4.conf.all.accept_source_route = 0
# 출발지를 속인 패킷 거르기
net.ipv4.conf.all.rp_filter = 1
```

`/etc/sysctl.d/99-hardening.conf`에 저장하고 `sysctl --system`으로 적용한다. 인터넷에서 찾은 값을 통째로 붙여 넣기보다 현재 값과 기본값을 먼저 확인해야 한다. 이미 안전한 기본값인 항목도 많다.

## 10년이 지나도 쓰는 것

명령어 이름은 바뀌었지만 확인하는 순서는 그대로다. 서비스가 떠 있는지, 포트가 열려 있는지, 권한이 맞는지, 로그에 무엇이 남았는지를 본다.

```bash
systemctl status nginx
ss -tlnp
ls -l /var/www
journalctl -u nginx --since "10 min ago"
```

필기 한쪽에는 "누가 발생시킨 로그인가, 얼마나 중요한 로그인가"라고 적혀 있다. 장애가 났을 때 로그를 보며 먼저 던질 만한 질문이다.

## 참고 자료

- [Red Hat: CentOS Linux EOL](https://www.redhat.com/en/topics/linux/centos-linux-eol)
