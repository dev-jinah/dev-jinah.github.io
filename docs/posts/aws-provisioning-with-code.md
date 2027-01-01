---
title: "콘솔 클릭에서 코드로: AWS 프로비저닝 다시 배우기"
description: "Java SDK로 서버를 만들던 예제를 Terraform으로 바꿔 보며, 단계만 적어 둔 여덟 편의 필기를 실제 순서로 채웠다."
category: infra
date: 2023-02-13
updated: 2027-01-01
origin: ["https://it1jina.tistory.com/243", "https://it1jina.tistory.com/244", "https://it1jina.tistory.com/263", "https://it1jina.tistory.com/267", "https://it1jina.tistory.com/268", "https://it1jina.tistory.com/270", "https://it1jina.tistory.com/271", "https://it1jina.tistory.com/272"]
---

2023년 2월에 가장 많이 쓴 주제가 AWS 프로비저닝이다. 계정, 환경, 설계, 코드, 테스트까지 단계별로 글을 나눠 여덟 편을 썼다. 순서는 잘 잡혀 있는데 직접 해 볼 코드는 하나뿐이었다. 그 코드에서 시작한다.

## 2023년의 코드

```java
AWSCredentials credentials = new BasicAWSCredentials("YOUR_ACCESS_KEY", "YOUR_SECRET_KEY");
AmazonEC2 ec2 = AmazonEC2ClientBuilder.standard()
        .withCredentials(new AWSStaticCredentialsProvider(credentials))
        .withRegion(Regions.US_EAST_1)
        .build();
ec2.runInstances(runInstancesRequest);
```

지금 보면 고칠 점이 세 가지다.

1. **키를 코드에 넣었다.** 이유와 대안은 [AWS 계정을 처음 만들었을 때 할 일](./aws-account-security)에 적었다.
2. **SDK 1.x는 2025년 12월 31일에 지원이 끝났다.** 새 코드는 2.x로 써야 한다.
3. **두 번 실행하면 서버가 두 대 생긴다.** 가장 중요한 문제다.

세 번째는 코드를 고쳐도 남는다. 이미 있는지 확인하고, 설정이 달라졌으면 바꾸고, 필요 없으면 지우는 일까지 모두 직접 짜야 한다.

## 원하는 상태를 적는다

인프라 코드 도구는 접근이 다르다. 만드는 순서 대신 결과를 적어 두면, 도구가 지금 상태와 비교해 필요한 것만 바꾼다.

| 도구 | 특징 |
| --- | --- |
| Terraform, OpenTofu | 여러 클라우드에서 쓴다. 사용자가 많다 |
| CloudFormation | AWS가 제공한다. 상태를 AWS가 관리한다 |
| AWS CDK | Java, TypeScript로 쓰면 CloudFormation으로 바뀐다 |
| AWS CLI, SDK | 한 번 하는 작업이나 애플리케이션 안에서 쓴다 |

필기에서는 Elastic Beanstalk을 구성 관리 도구로 적었는데, 애플리케이션을 올리면 서버까지 준비해 주는 PaaS에 가깝다.

## 같은 서버를 Terraform으로

```hcl
terraform {
  required_version = ">= 1.11"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }

  backend "s3" {
    bucket       = "example-terraform-state"
    key          = "web/terraform.tfstate"
    region       = "ap-northeast-2"
    encrypt      = true
    use_lockfile = true
  }
}

provider "aws" {
  region = "ap-northeast-2"
}

data "aws_ssm_parameter" "al2023" {
  name = "/aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-arm64"
}

resource "aws_instance" "web" {
  ami           = data.aws_ssm_parameter.al2023.value
  instance_type = "t4g.micro"

  metadata_options {
    http_tokens = "required"
  }

  root_block_device {
    volume_type = "gp3"
    encrypted   = true
  }

  tags = {
    Name        = "web"
    Environment = "dev"
  }
}
```

- AMI ID를 직접 적지 않고 최신 Amazon Linux를 찾는다. 대신 새 이미지가 나오면 서버를 바꾸겠다는 계획이 나올 수 있다. 운영에서는 확인한 ID로 고정하는 편이 안전하다.
- `http_tokens = "required"`는 서버 정보를 가져갈 때 토큰을 요구한다. 애플리케이션 취약점으로 서버의 자격 증명이 새는 것을 막는 데 도움이 된다.
- 태그는 나중에 비용을 나누고 주인을 찾을 때 쓴다.

```bash
terraform init
terraform plan -out=tfplan    # 무엇이 바뀌는지 본다
terraform apply tfplan
```

두 번 실행해도 서버는 한 대다. 바뀐 것이 없으면 아무 일도 하지 않는다.

## 상태 파일

Terraform은 만든 것의 목록을 상태 파일에 적는다. 이 파일이 가장 조심해야 할 부분이다.

- 비밀번호 같은 값이 그대로 들어갈 수 있다. Git에 올리지 않는다.
- 두 사람이 동시에 실행하면 꼬인다. 잠금이 필요하다.

예전 글에는 잠금용 DynamoDB 테이블을 함께 만들라고 나온다. 지금은 S3만으로 잠글 수 있고(`use_lockfile`), DynamoDB 방식은 없어질 예정이다. 상태를 담는 버킷에는 버전 관리를 켜서 되돌릴 수 있게 한다.

## 필기의 단계를 채워 보면

| 2023년 필기 | 실제로 하는 일 |
| --- | --- |
| 계정과 권한 | 개발과 운영 계정을 나누고 역할로 로그인 |
| 개발 환경 설정 | Terraform과 AWS CLI 설치, 버전 고정 |
| 아키텍처 설계 | 요구 사항, 장애가 났을 때의 영향, 예상 비용을 적는다 |
| 코드 개발 | 네트워크, 데이터, 애플리케이션으로 나눈다 |
| 테스트 | 아래 순서대로 |
| 배포 | 리뷰한 계획을 그대로 적용 |

개발 환경으로 적어 둔 Cloud9은 2024년 7월 25일부터 신규 고객을 받지 않는다. 내 PC에서 쓰거나 브라우저의 CloudShell을 쓰면 된다.

## 인프라 코드 테스트하기

```bash
terraform fmt -check     # 형식
terraform validate       # 문법과 참조
terraform plan           # 실제 계정과 비교
```

세 가지를 통과해도 실제로 만들다가 실패할 수 있다. 권한이 모자라거나 한도에 걸리거나 이름이 이미 쓰이는 경우다. 그래서 테스트 계정에 한 번 만들어 보고 `terraform destroy`로 지운다.

풀 리퀘스트에 `plan` 결과를 붙이면 리뷰하는 사람이 코드와 영향을 함께 볼 수 있다. 가장 먼저 찾을 단어는 `destroy`와 `must be replaced`다. DB에 이 말이 붙어 있으면 바로 멈춰야 한다.

```hcl
resource "aws_db_instance" "main" {
  # ...
  deletion_protection = true

  lifecycle {
    prevent_destroy = true
  }
}
```

## 이미 콘솔로 만들었다면

모두 지우고 다시 만들 필요는 없다.

1. 새로 만드는 것부터 코드로 쓴다.
2. 기존 것은 중요한 순서대로 `import` 블록으로 가져온다.
3. `plan`에 바뀌는 것이 없다고 나올 때까지 코드를 맞춘다.
4. 그 뒤에는 콘솔에서 고치지 않는다. 급해서 고쳤다면 코드에도 반영한다.

4번이 지켜지지 않으면 코드와 실제가 달라진다. 다음 사람이 `apply`를 하는 순간 급하게 고친 내용이 사라진다.

## 다시 정한 공부 순서

2023년 필기의 첫 글은 공부 순서였다. 지금이라면 이렇게 한다.

1. 콘솔에서 서버 한 대를 직접 만들어 본다. 무엇을 고르는지 눈으로 봐야 코드가 읽힌다.
2. 같은 것을 Terraform으로 만들고 지운다.
3. 로드 밸런서와 DB를 더한다.
4. GitHub Actions에서 `plan`이 돌게 한다.
5. 일부러 콘솔에서 바꿔 보고 `plan`이 무엇을 알려 주는지 본다.

## 참고 자료

- [AWS SDK for Java 1.x 지원 종료](https://aws.amazon.com/blogs/developer/announcing-end-of-support-for-aws-sdk-for-java-v1-x-on-december-31-2025)
- [Terraform: S3 백엔드](https://developer.hashicorp.com/terraform/language/backend/s3)
- [Cloud9에서 옮기는 방법](https://aws.amazon.com/blogs/devops/how-to-migrate-from-aws-cloud9-to-aws-ide-toolkits-or-aws-cloudshell)
