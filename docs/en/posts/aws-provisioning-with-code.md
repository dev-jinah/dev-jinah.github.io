---
title: "From console clicks to code: learning AWS provisioning again"
description: "I turned an old Java SDK example into Terraform and filled in eight notes that only listed the steps."
category: infra
date: 2023-02-13
updated: 2027-01-01
origin: ["https://it1jina.tistory.com/243", "https://it1jina.tistory.com/244", "https://it1jina.tistory.com/263", "https://it1jina.tistory.com/267", "https://it1jina.tistory.com/268", "https://it1jina.tistory.com/270", "https://it1jina.tistory.com/271", "https://it1jina.tistory.com/272"]
---

AWS provisioning was the topic I wrote about most in February 2023. I split it into account, environment, design, code and testing, eight posts in all. The order makes sense, but there was only one piece of code to try. I will start from that.

## The code from 2023

```java
AWSCredentials credentials = new BasicAWSCredentials("YOUR_ACCESS_KEY", "YOUR_SECRET_KEY");
AmazonEC2 ec2 = AmazonEC2ClientBuilder.standard()
        .withCredentials(new AWSStaticCredentialsProvider(credentials))
        .withRegion(Regions.US_EAST_1)
        .build();
ec2.runInstances(runInstancesRequest);
```

Three things need to change.

1. **The keys are in the code.** I explain why, and what to do about it, in [Your first day with an AWS account](./aws-account-security).
2. **Support for SDK 1.x ended on 31 December 2025.** New code should use 2.x.
3. **Run it twice and you get two servers.** This is the big one.

Fixing the code does not solve the third. You would have to check whether the server exists, update it if the settings differ, and delete it when it is no longer needed.

## Describe the result

Infrastructure as code works differently. You describe the result you want, and the tool compares it with what exists and changes only what is needed.

| Tool | Notes |
| --- | --- |
| Terraform, OpenTofu | Works with many clouds, widely used |
| CloudFormation | Provided by AWS, which also keeps the state |
| AWS CDK | Write Java or TypeScript, and it becomes CloudFormation |
| AWS CLI, SDK | One-off tasks, or calls from inside an application |

My notes call Elastic Beanstalk a configuration management tool. It is closer to a PaaS: you upload an application, and it prepares the servers.

## The same server in Terraform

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

- It looks up the latest Amazon Linux image, so there is no AMI ID in the code. The downside is that a new image can lead to a plan that replaces the server. In production, pin an ID you have tested.
- `http_tokens = "required"` asks for a token before giving out instance metadata. It helps to stop an application flaw from leaking the server's credentials.
- Tags help you split the bill and find the owner later.

```bash
terraform init
terraform plan -out=tfplan    # see what will change
terraform apply tfplan
```

Run it twice and there is still one server. If nothing has changed, it does nothing.

## The state file

Terraform keeps a list of what it created in a state file. This is the part that needs the most care.

- It can contain passwords as plain text. Never commit it to Git.
- Two people running it at once can corrupt it, so you need a lock.

Older tutorials tell you to create a DynamoDB table for locking. S3 can now do it alone with `use_lockfile`, and the DynamoDB option is going to be removed. Turn on versioning for the state bucket so that you can go back.

## Filling in the steps

| My 2023 notes | What you actually do |
| --- | --- |
| Account and permissions | Separate development and production accounts, sign in with roles |
| Development environment | Install Terraform and the AWS CLI, and pin their versions |
| Architecture | Write down the requirements, the impact of a failure and the expected cost |
| Code | Split it into network, data and application |
| Testing | See below |
| Deployment | Apply exactly the plan that was reviewed |

My notes suggest Cloud9 as the development environment. It has not accepted new customers since 25 July 2024. Use your own computer, or CloudShell in the browser.

## Testing infrastructure code

```bash
terraform fmt -check     # style
terraform validate       # syntax and references
terraform plan           # compare with the real account
```

Even if all three pass, creating the resources can still fail. You may lack a permission, reach a quota, or pick a name that is taken. So create everything once in a test account, then remove it with `terraform destroy`.

Attach the `plan` output to the pull request, and reviewers can see both the code and its effect. Look first for `destroy` and `must be replaced`. If either appears next to a database, stop.

```hcl
resource "aws_db_instance" "main" {
  # ...
  deletion_protection = true

  lifecycle {
    prevent_destroy = true
  }
}
```

## If you already built it in the console

You do not have to delete everything and start again.

1. Write new things in code from now on.
2. Bring in the existing ones with `import` blocks, starting with the most important.
3. Adjust the code until `plan` shows no changes.
4. After that, do not edit in the console. If you had to in an emergency, update the code as well.

If number 4 is ignored, the code and reality drift apart. The next person who runs `apply` will wipe out the emergency fix.

## The study plan, revised

The first of these notes was a study plan. Today I would do it this way.

1. Create one server by hand in the console. The code is easier to read once you have seen the choices.
2. Create the same thing with Terraform, then delete it.
3. Add a load balancer and a database.
4. Run `plan` in GitHub Actions.
5. Change something in the console on purpose, and see what `plan` tells you.

## References

- [End of support for AWS SDK for Java 1.x](https://aws.amazon.com/blogs/developer/announcing-end-of-support-for-aws-sdk-for-java-v1-x-on-december-31-2025)
- [Terraform: S3 backend](https://developer.hashicorp.com/terraform/language/backend/s3)
- [Migrating from Cloud9](https://aws.amazon.com/blogs/devops/how-to-migrate-from-aws-cloud9-to-aws-ide-toolkits-or-aws-cloudshell)
