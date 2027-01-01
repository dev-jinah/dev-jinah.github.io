---
title: "해시, 비밀번호, 인증서: 첫날 필기에서 다시 시작하기"
description: "수업에서 만든 장난감 해시 함수의 충돌을 찾아보고, MD5와 1024비트 RSA로 배운 내용을 지금 기준으로 고친다."
category: security
date: 2016-07-01
updated: 2027-01-01
origin: ["https://it1jina.tistory.com/1", "https://it1jina.tistory.com/2", "https://it1jina.tistory.com/3", "https://it1jina.tistory.com/5", "https://it1jina.tistory.com/36", "https://it1jina.tistory.com/78", "https://it1jina.tistory.com/134"]
---

보안 수업 첫날 필기에는 해시, 대칭키, 공개키, 인증서가 한꺼번에 나온다. 에니그마와 비트코인까지 한 페이지에 있다. 용어만 적어 둔 그날의 메모를 차례로 풀어 본다.

## 해시 함수 만들어 보기

필기에는 해시의 원리를 익히려고 만든 연습용 알고리즘이 있다.

1. 입력한 숫자를 앞뒤 절반으로 나눈다.
2. 앞을 뒤로 나눈다.
3. 결과의 소수점 아래 6번째부터 10번째 자리만 남긴다.

```text
1234567890 → 12345 / 67890 = 0.1818382677...
           → 82677
```

긴 입력이 짧은 값으로 바뀌고, 결과만 보고 입력을 되찾기 어려워 보인다. 그런데 이 함수는 금방 깨진다. 앞뒤를 같은 수로 나누면 비율이 그대로이기 때문이다.

```text
0246913578 → 2469 / 13578 = 0.1818382677...
           → 82677
```

서로 다른 두 입력이 같은 값을 냈다. 이것을 **충돌**이라고 한다. 좋은 해시 함수는 충돌이 없는 함수가 아니다. 입력의 수가 결과의 수보다 많으니 충돌은 반드시 있다. 그것을 일부러 찾아내기가 현실적으로 불가능해야 한다.

그날 배운 MD5는 이 조건을 잃었다. SHA-1도 마찬가지다. 파일이 바뀌지 않았는지 확인하려면 SHA-256 이상을 쓴다.

```bash
sha256sum download.iso
```

## 비밀번호는 빠른 해시로 저장하지 않는다

필기에는 공격 방법과 대응도 적혀 있다.

- **무차별 대입**: 가능한 값을 모두 넣어 본다.
- **사전 공격**: 자주 쓰는 비밀번호 목록을 넣어 본다.
- **레인보우 테이블**: 미리 계산해 둔 해시와 비교한다.
- **대응**: salt를 친다.

salt는 사용자마다 다른 무작위 값을 비밀번호에 더하는 방법이다. 같은 비밀번호라도 해시가 달라지므로 미리 계산한 표가 쓸모없어진다.

필기에서 빠진 것은 속도다. SHA-256은 파일을 확인하기에는 좋지만 너무 빨라서, 공격자도 아주 많은 후보를 시험할 수 있다. 비밀번호에는 일부러 느리게 만든 Argon2id, scrypt, bcrypt를 쓴다.

```java
PasswordEncoder encoder = PasswordEncoderFactories.createDelegatingPasswordEncoder();

String stored = encoder.encode(rawPassword);           // 저장
boolean ok = encoder.matches(rawPassword, stored);     // 확인
```

salt는 라이브러리가 알아서 만들어 결과에 함께 저장한다.

규칙도 바뀌었다. 미국 NIST의 2025년 지침은 비밀번호만으로 로그인한다면 최소 15자를 요구하고, 대문자나 특수문자를 강제하는 규칙은 두지 말라고 한다. 대신 유출된 적이 있는 비밀번호를 막는다.

## 대칭키와 공개키

| | 대칭키 | 공개키 |
| --- | --- | --- |
| 키 | 하나를 함께 쓴다 | 공개키와 개인키 한 쌍 |
| 속도 | 빠르다 | 느리다 |
| 어려운 점 | 키를 어떻게 전할 것인가 | 공개키가 진짜 그 사람 것인가 |
| 예 | AES | RSA, ECDSA |

HTTPS는 둘을 함께 쓴다. 공개키 방식으로 상대를 확인하고 임시 키를 나눈 다음, 실제 데이터는 빠른 대칭키로 암호화한다.

9월 필기에는 "SHA1은 암호화로 쓰이기도 하지만 암호화가 아님"이라고 적혀 있다. 지금도 자주 헷갈리는 부분이다. 암호화는 키로 되돌릴 수 있고, 해시는 되돌리지 않는 것이 목적이다.

## 인증서

공개키가 진짜인지는 인증 기관이 서명으로 보증한다. 브라우저는 믿는 루트 인증서까지 서명을 따라 올라가며 확인한다.

수업에서는 이렇게 키를 만들었다.

```bash
openssl genrsa -out ca.key 1024
```

1024비트 RSA는 더 이상 안전하지 않다. 지금은 2048비트 이상이나 타원곡선 키를 쓴다.

```bash
openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 -out server.key
openssl req -new -key server.key -out server.csr -subj "/CN=www.example.com" \
  -addext "subjectAltName=DNS:www.example.com"
```

필기에는 "발급 요청을 해서 인증기관에 주면 끝나는데 돈이 없어서" 자체 서명으로 실습했다고 적혀 있다. 지금은 Let's Encrypt에서 무료로 받을 수 있다.

유효 기간은 점점 짧아진다. 공개 인증서의 최대 기간은 2026년 3월 15일부터 200일이고, 2027년 3월 15일부터 100일, 2029년 3월 15일부터 47일이 된다. 달력에 적어 두고 손으로 갱신하는 방식은 곧 어려워진다. 갱신을 자동화하고 만료를 감시해야 한다.

## 다음 변화

충분히 큰 양자 컴퓨터가 나오면 RSA와 타원곡선 암호는 깨진다. NIST는 2024년에 이를 대비한 표준으로 ML-KEM을 발표했고, 브라우저와 서버에 적용되고 있다. 지금 할 수 있는 준비는 암호 알고리즘을 코드에 박아 두지 않고 바꿀 수 있게 만드는 것이다.

## 참고 자료

- [NIST SP 800-63B: Authenticators](https://pages.nist.gov/800-63-4/sp800-63b/authenticators)
- [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
- [DigiCert: TLS certificate validity FAQ](https://www.digicert.com/faq/tls-ssl-certificate-validity)
