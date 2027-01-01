---
title: "AWS 계정을 처음 만들었을 때 할 일"
description: "IAM 사용자와 액세스 키로 시작하던 필기를 임시 자격 증명 기준으로 고치고, 규정 준수의 책임이 어디까지인지 정리했다."
category: security
date: 2023-02-10
updated: 2027-01-01
origin: ["https://it1jina.tistory.com/259", "https://it1jina.tistory.com/260", "https://it1jina.tistory.com/261", "https://it1jina.tistory.com/269"]
---

2023년 필기에는 IAM, KMS, CloudTrail 같은 이름과 PCI DSS, ISO 27001 같은 인증이 나란히 적혀 있다. 무엇부터 해야 하는지는 없다. 계정을 막 만든 사람의 순서로 다시 적었다.

## 책임은 나뉘어 있다

| AWS가 맡는 것 | 내가 맡는 것 |
| --- | --- |
| 데이터 센터, 하드웨어, 가상화 | 계정과 권한 |
| 관리형 서비스의 운영체제 패치 | EC2의 운영체제 패치 |
| 암호화 기능 제공 | 무엇을 암호화하고 누가 볼지 결정 |

AWS가 아무리 안전해도 액세스 키를 GitHub에 올리면 소용없다.

## 첫날에 할 일

1. **루트 사용자에 MFA를 켠다.** 루트 사용자의 액세스 키는 만들지 않는다.
2. **평소에 쓸 계정을 따로 만든다.** 루트는 꼭 필요한 일에만 쓴다.
3. **예산 알림을 켠다.** 비용이 갑자기 늘어나는 것은 계정이 도용됐다는 신호일 수도 있다.
4. **CloudTrail 추적을 만든다.** 기본 이벤트 기록은 90일만 볼 수 있어서, 더 오래 남기려면 S3에 저장해야 한다.
5. **쓰지 않는 리전을 확인한다.** 공격자는 내가 보지 않는 리전에 서버를 띄우기도 한다.

## 액세스 키 대신 역할

필기에는 IAM 사용자를 만들고 인증 정보를 발급받는 순서로 적혀 있다. 이렇게 만든 키는 직접 지울 때까지 계속 쓸 수 있다. 새어 나가면 피해도 계속된다.

지금은 잠깐만 쓰고 사라지는 자격 증명을 쓰는 것이 기본이다.

| 누가 | 방법 |
| --- | --- |
| 개발자 | IAM Identity Center로 로그인 (`aws sso login`) |
| EC2, ECS, Lambda | IAM 역할 연결 |
| GitHub Actions | OIDC로 역할 사용 |

코드에서는 키를 적지 않는다. SDK가 환경에 맞는 자격 증명을 알아서 찾는다.

```java
S3Client s3 = S3Client.builder()
        .region(Region.AP_NORTHEAST_2)
        .build();          // 키를 넣지 않는다
```

필기에는 역할을 "사용자에게 연결한다"고 적었다. 정확히는 사용자가 역할을 잠시 **맡는다**(assume). 누가 맡을 수 있는지는 역할의 신뢰 정책에, 맡은 동안 무엇을 할 수 있는지는 권한 정책에 적는다.

## 필요한 만큼만 허용하기

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["s3:GetObject", "s3:PutObject"],
      "Resource": "arn:aws:s3:::example-images/products/*"
    }
  ]
}
```

상품 이미지를 읽고 쓰는 것만 된다. 다른 버킷을 보거나 파일을 지울 수는 없다.

처음부터 딱 맞추기는 어렵다. IAM Access Analyzer가 실제 사용 기록을 바탕으로 정책을 제안해 주니, 개발 환경에서 조금 넓게 시작한 다음 줄여 가는 방법도 있다. 운영 환경에 `"Action": "*"`를 남겨 두지만 않으면 된다.

## 비밀 값과 암호화

- DB 비밀번호와 외부 API 키는 Secrets Manager나 Parameter Store에 둔다.
- S3에 새로 올리는 파일은 2023년 1월부터 기본으로 암호화된다. EBS와 RDS는 켜져 있는지 확인한다.
- 만들 때 암호화하지 않은 RDS는 나중에 켤 수 없다. 스냅샷을 암호화해 복사한 다음 새로 복원해야 한다.

## 인증을 받은 것은 AWS다

필기에는 AWS가 PCI DSS, ISO 27001, SOC 같은 기준을 지킨다고 적혀 있다. 그렇다고 AWS 위에 만든 내 서비스가 저절로 인증을 받은 것은 아니다.

데이터 센터의 출입 통제 같은 항목은 AWS의 보고서로 대신할 수 있다. 이 보고서는 AWS Artifact에서 받는다. 누가 고객 정보를 볼 수 있는지, 퇴사자의 계정을 지웠는지는 내가 증명해야 한다.

- **AWS Config**: 설정이 규칙에서 벗어났는지 확인한다.
- **CloudTrail**: 누가 언제 무엇을 했는지 남긴다.
- **Security Hub**: 점검 결과를 한곳에 모은다.

## 키가 새어 나갔다면

1. 그 키를 **바로 비활성화한다.** 지우는 것은 조사한 뒤에 한다.
2. CloudTrail에서 그 키로 한 일을 찾는다. 모든 리전을 봐야 한다.
3. 모르는 사용자, 역할, 키, 서버가 생겼는지 확인하고 정리한다.
4. 새 자격 증명은 키가 아닌 역할로 바꾼다.
5. AWS Support에 알린다.

Git에서 커밋을 지우는 것으로는 부족하다. 한 번 올라간 키는 이미 복사됐다고 봐야 한다.

## 참고 자료

- [IAM 보안 모범 사례](https://docs.aws.amazon.com/IAM/latest/UserGuide/best-practices.html)
- [AWS 공동 책임 모델](https://aws.amazon.com/compliance/shared-responsibility-model/)
