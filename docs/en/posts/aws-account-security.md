---
title: "Your first day with an AWS account"
description: "I replaced the IAM users and access keys in my old notes with temporary credentials, and worked out who is responsible for compliance."
category: security
date: 2023-02-10
updated: 2027-01-01
origin: ["https://it1jina.tistory.com/259", "https://it1jina.tistory.com/260", "https://it1jina.tistory.com/261", "https://it1jina.tistory.com/269"]
---

My 2023 notes list names such as IAM, KMS and CloudTrail next to standards such as PCI DSS and ISO 27001. They do not say what to do first. This version follows the order of someone who has just created an account.

## Responsibility is shared

| AWS takes care of | You take care of |
| --- | --- |
| Data centres, hardware, virtualisation | Accounts and permissions |
| Patching the OS behind managed services | Patching the OS on EC2 |
| Providing encryption | Deciding what to encrypt and who can read it |

However secure AWS is, it cannot help you if you push an access key to GitHub.

## On day one

1. **Turn on MFA for the root user.** Do not create access keys for it.
2. **Create a separate account for daily work.** Use root only when you have to.
3. **Set up budget alerts.** A sudden jump in cost may mean that someone else is using your account.
4. **Create a CloudTrail trail.** The default event history goes back only 90 days. To keep more, save it to S3.
5. **Look at the regions you do not use.** Attackers sometimes start servers where you never look.

## Roles instead of access keys

My notes start by creating an IAM user and its credentials. Those keys work until you delete them, so if they leak, the damage continues too.

The usual practice now is to use credentials that expire after a short time.

| Who | How |
| --- | --- |
| Developers | Sign in with IAM Identity Center (`aws sso login`) |
| EC2, ECS, Lambda | Attach an IAM role |
| GitHub Actions | Use a role through OIDC |

Your code contains no keys. The SDK finds the right credentials for the environment.

```java
S3Client s3 = S3Client.builder()
        .region(Region.AP_NORTHEAST_2)
        .build();          // no keys here
```

I wrote that you "attach a role to a user". More precisely, a user **assumes** a role for a while. The role's trust policy says who may do that, and its permission policy says what they can do in the meantime.

## Allow only what is needed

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

This allows reading and writing product images. It does not allow looking at other buckets or deleting files.

It is hard to get this exactly right at first. IAM Access Analyzer can suggest a policy based on what was really used, so you can start a little wide in development and narrow it down. Just do not leave `"Action": "*"` in production.

## Secrets and encryption

- Keep database passwords and external API keys in Secrets Manager or Parameter Store.
- New objects in S3 have been encrypted by default since January 2023. For EBS and RDS, check that it is turned on.
- You cannot switch on encryption for an existing RDS instance. You have to copy a snapshot with encryption and restore from it.

## The certificate belongs to AWS

My notes say that AWS meets standards such as PCI DSS, ISO 27001 and SOC. That does not certify the service you build on top of it.

For items such as physical access to data centres, you can use AWS's own reports, which are available in AWS Artifact. Who can see customer data, and whether a former employee's account was removed, is for you to prove.

- **AWS Config** checks whether settings have drifted from your rules.
- **CloudTrail** records who did what, and when.
- **Security Hub** gathers the findings in one place.

## If a key leaks

1. **Deactivate the key immediately.** Delete it after you have investigated.
2. Use CloudTrail to find out what was done with it, in every region.
3. Look for users, roles, keys and servers you do not recognise, and remove them.
4. Replace the key with a role.
5. Tell AWS Support.

Removing the commit from Git is not enough. Once a key has been pushed, assume that someone has copied it.

## References

- [Security best practices in IAM](https://docs.aws.amazon.com/IAM/latest/UserGuide/best-practices.html)
- [AWS shared responsibility model](https://aws.amazon.com/compliance/shared-responsibility-model/)
