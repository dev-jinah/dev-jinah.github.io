---
title: "EC2와 저장소 고르기: 이름 읽는 법부터 gp3까지"
description: "m7g.large 같은 이름을 읽는 법과 EBS, S3, 인스턴스 스토어의 차이를 웹 서비스 기준으로 정리했다."
category: infra
date: 2023-02-05
updated: 2027-01-01
origin: ["https://it1jina.tistory.com/249", "https://it1jina.tistory.com/250", "https://it1jina.tistory.com/251", "https://it1jina.tistory.com/266"]
---

2023년 필기에는 EC2 인스턴스 유형 다섯 가지가 길게 적혀 있다. 범용, 컴퓨팅 최적화, 메모리 최적화, 가속 컴퓨팅, 스토리지 최적화다. 설명은 자세한데 정작 콘솔에서 만나는 `m7g.large` 같은 이름은 나오지 않는다.

## 이름 읽기

```text
m 7 g . large
│ │ │    └ 크기
│ │ └ 프로세서 (g: Graviton, i: Intel, a: AMD)
│ └ 세대
└ 종류
```

| 종류 | 필기의 분류 | 어울리는 일 |
| --- | --- | --- |
| t, m | 범용 | 웹 서버, 작은 서비스 |
| c | 컴퓨팅 최적화 | 이미지 변환, 계산이 많은 배치 |
| r, x | 메모리 최적화 | 큰 캐시, DB |
| g, p | 가속 컴퓨팅 | 그래픽, 머신러닝 |
| i, d | 스토리지 최적화 | 디스크를 많이 쓰는 분산 저장소 |

같은 종류라면 세대 숫자가 큰 쪽이 대체로 가격 대비 성능이 좋다.

`g`가 붙은 Graviton은 ARM 프로세서다. 순수한 Java 애플리케이션은 대부분 그대로 돌아간다. 네이티브 라이브러리를 쓰거나 도커 이미지를 배포한다면 arm64용이 있는지 확인해야 한다.

## t 시리즈의 함정

t 시리즈는 평소에 CPU를 조금만 쓰면서 크레딧을 모으고, 바쁠 때 꺼내 쓴다. 개발 서버에는 좋지만 계속 바쁜 서버에는 맞지 않는다.

- `t2`는 크레딧이 떨어지면 느려진다.
- `t3`부터는 기본 설정에서 느려지지 않는 대신 추가 요금이 나올 수 있다.

서비스가 이유 없이 느려졌다면 CloudWatch에서 `CPUCreditBalance`를 확인한다.

## 고르는 순서

1. 범용 인스턴스 작은 크기로 시작한다.
2. 실제와 비슷한 요청을 보내 본다.
3. CPU, 메모리, 네트워크, 디스크 가운데 무엇이 먼저 차는지 본다.
4. 먼저 차는 것에 맞춰 종류를 바꾼다.

메모리 사용량은 CloudWatch 기본 지표에 없다. 에이전트를 설치해야 보인다. Java는 힙 말고도 메모리를 쓰므로 힙을 서버 메모리 전체로 잡으면 안 된다.

## 저장소 세 가지

| | EBS | 인스턴스 스토어 | S3 |
| --- | --- | --- | --- |
| 비유 | 떼었다 붙이는 디스크 | 서버에 박힌 디스크 | 인터넷 파일 창고 |
| 서버를 중지하면 | 남는다 | 사라진다 | 상관없다 |
| 여러 서버가 함께 | 대부분 안 된다 | 안 된다 | 된다 |
| 용도 | OS, DB | 임시 파일, 캐시 | 이미지, 백업, 로그 |

필기에는 EBS 데이터가 "손실 없이 유지된다"고 적혀 있다. 조건을 붙여야 한다.

- EBS 볼륨은 가용 영역 하나에 있다. 다른 영역의 서버에 바로 붙일 수 없다.
- 루트 볼륨은 기본적으로 인스턴스를 종료할 때 함께 지워진다.
- 실수로 지운 파일은 돌아오지 않는다. 스냅샷을 정기적으로 만들어야 한다.

## gp2에서 gp3로

오래된 글을 따라 하면 아직 gp2를 만들기 쉽다.

| | gp2 | gp3 |
| --- | --- | --- |
| 성능 | 용량에 비례(1GiB당 3 IOPS) | 용량과 상관없이 3,000 IOPS부터 |
| 더 빠르게 하려면 | 용량을 늘린다 | IOPS와 처리량만 따로 늘린다 |
| 1GB당 가격 | 기준 | 최대 20% 저렴 |

gp3는 2025년 9월부터 볼륨 하나에 64TiB, 80,000 IOPS까지 쓸 수 있다. 볼륨 종류는 서버를 켜 둔 채로 바꿀 수 있다.

## 이미지는 S3로

서버 디스크에 이미지를 저장하면 서버를 늘리는 순간 문제가 된다. 한 대에만 파일이 있기 때문이다.

파일을 애플리케이션 서버에 거치지 않고 브라우저에서 바로 올리게 할 수도 있다. 서버는 잠깐만 쓸 수 있는 주소를 만들어 준다.

```java
PutObjectRequest object = PutObjectRequest.builder()
        .bucket("example-images")
        .key("products/" + UUID.randomUUID() + ".jpg")
        .contentType("image/jpeg")
        .build();

PresignedPutObjectRequest presigned = presigner.presignPutObject(r -> r
        .signatureDuration(Duration.ofMinutes(5))
        .putObjectRequest(object));

return presigned.url().toString();
```

버킷은 공개하지 않는다. 새로 만드는 버킷은 2023년 4월부터 퍼블릭 접근이 기본으로 막혀 있다. 사용자에게 보여 줄 때는 [CloudFront](./cdn-and-edge)를 앞에 둔다.

## 참고 자료

- [Amazon EC2 인스턴스 유형](https://aws.amazon.com/ec2/instance-types/)
- [Amazon EBS 범용 볼륨](https://aws.amazon.com/ebs/general-purpose/)
- [gp3 볼륨 한도 확대](https://aws.amazon.com/about-aws/whats-new/2025/09/amazon-ebs-size-provisioned-performance-gp3-volumes)
