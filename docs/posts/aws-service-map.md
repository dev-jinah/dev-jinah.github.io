---
title: "AWS 서비스가 너무 많을 때: 웹 서비스 하나로 그리는 지도"
description: "이름만 늘어놓은 2023년 필기를 웹 서비스 하나의 구조로 다시 묶고, 그사이 사라진 서비스도 표시했다."
category: infra
date: 2023-02-04
updated: 2027-01-01
origin: ["https://it1jina.tistory.com/245", "https://it1jina.tistory.com/246", "https://it1jina.tistory.com/247", "https://it1jina.tistory.com/248", "https://it1jina.tistory.com/258", "https://it1jina.tistory.com/278"]
---

2023년 2월에 AWS를 공부하며 서비스 이름을 잔뜩 적었다. EC2, S3, RDS, Route 53, Kinesis, EMR까지 이어지는데, 다시 읽어도 머리에 남지 않는다. 이름만 있고 서로 어떻게 이어지는지가 없기 때문이다.

웹 서비스 하나를 가운데 두고 다시 그려 봤다.

## 요청이 지나가는 길

```text
사용자
  → Route 53        주소를 찾는다
  → CloudFront      가까운 곳에서 정적 파일을 준다
  → ALB             서버를 골라 보낸다
  → EC2 또는 ECS     애플리케이션이 돈다
      → RDS         주문과 회원 같은 데이터
      → ElastiCache 자주 읽는 데이터
      → S3          이미지와 파일
      → SQS         나중에 처리할 일
```

처음 배운다면 이 아홉 개로 충분하다. 나머지는 필요할 때 찾아보면 된다.

## 클라우드는 무엇을 대신해 주나

필기에는 장점이 다섯 가지 적혀 있다. 접근성, 확장성, 경제성, 보안성, 안정성이다. 맞는 말이지만 조건이 붙는다.

| 필기 | 덧붙일 말 |
| --- | --- |
| 쓴 만큼만 낸다 | 켜 두고 잊은 것도 쓴 것으로 계산된다 |
| 확장된다 | 서버를 늘려도 DB가 버티지 못하면 소용없다 |
| 안전하다 | 데이터와 권한 설정은 내 책임이다 |
| 장애에 강하다 | 가용 영역을 나눠 배치했을 때의 이야기다 |

## 리전과 가용 영역

- **리전**: 서울, 도쿄처럼 떨어진 지역이다. 사용자와의 거리, 법적 요구, 가격을 보고 고른다.
- **가용 영역(AZ)**: 리전 안에서 전력과 네트워크가 나뉜 데이터 센터 묶음이다.

필기에서는 AZ를 그냥 "지역"이라고 옮겨 리전과 헷갈렸다. 서버 두 대를 만들더라도 같은 AZ에 두면 그곳에 문제가 생겼을 때 함께 멈춘다.

## 데이터를 어디에 둘까

| 데이터 | 서비스 |
| --- | --- |
| 관계가 있고 트랜잭션이 필요하다 | RDS, Aurora |
| 키로 빠르게 읽고 양이 매우 많다 | DynamoDB |
| 잠깐 저장하고 자주 읽는다 | ElastiCache |
| 파일이다 | S3 |
| 오래 쌓아 두고 분석한다 | S3와 Athena, Redshift |

필기의 마지막 글에는 DynamoDB와 ElastiCache가 스토리지로 묶여 있다. 데이터베이스와 캐시로 나누는 편이 이해하기 쉽다.

## 그 뒤로 바뀐 것

필기에 적은 서비스 가운데 지금 그대로 시작하면 안 되는 것이 있다.

- **Elastic Transcoder**: 2025년 11월 13일에 종료됐다. 영상 변환은 MediaConvert를 쓴다.
- **CloudSearch**: 2024년부터 신규 고객을 받지 않는다. AWS는 OpenSearch Service로 옮기는 방법을 안내한다.
- **공인 IPv4**: 2024년 2월부터 주소 하나에 시간당 0.005달러를 받는다. 한 달이면 3.65달러쯤이다. 서버마다 공인 IP를 붙이던 습관은 이제 비용이 된다.

클라우드 점유율처럼 해마다 달라지는 숫자는 옮기지 않았다.

## 공부할 때 비용부터 막기

1. 루트 계정에 MFA를 켠다.
2. AWS Budgets로 예산을 정하고 알림을 받는다.
3. 실습이 끝나면 지운다. 로드 밸런서, NAT 게이트웨이, EBS 볼륨은 서버를 꺼도 요금이 나온다.

예산 알림은 돈을 쓰지 못하게 막는 기능이 아니다. 알려 줄 뿐이고 몇 시간 늦게 올 수도 있다.

## 이어서 읽기

- [EC2와 저장소 고르기](./choosing-ec2-and-storage)
- [요청 하나가 서버에 닿기까지](./request-path-on-aws)
- [CDN과 엣지](./cdn-and-edge)
- [AWS 계정을 처음 만들었을 때](./aws-account-security)
- [콘솔 클릭에서 코드로](./aws-provisioning-with-code)

## 참고 자료

- [AWS: Elastic Transcoder 지원 종료](https://aws.amazon.com/blogs/media/support-for-amazon-elastic-transcoder-ending-soon)
- [AWS: 공인 IPv4 주소 요금](https://aws.amazon.com/blogs/aws/new-aws-public-ipv4-address-charge-public-ip-insights)
