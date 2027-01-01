---
title: "prod로 실행했는데 local로 잡힌다? 원인 7가지"
description: "Spring Boot 프로파일이 적용되지 않을 때 확인할 것을 자주 겪은 순서로 정리했다."
category: java-spring
date: 2026-02-25
koOnly: true
origin: ["https://velog.io/@jahappy/Spring-Boot-prod%EB%A1%9C-%EC%8B%A4%ED%96%89%ED%96%88%EB%8A%94%EB%8D%B0-local%EB%A1%9C-%EC%9E%A1%ED%9E%8C%EB%8B%A4-%EC%9A%B4%EC%98%81%EC%97%90%EC%84%9C-%EC%A7%84%EC%A7%9C-%EB%A7%8E%EC%9D%B4-%ED%84%B0%EC%A7%80%EB%8A%94-%EC%9B%90%EC%9D%B8-TOP-7"]
---

### (운영에서 진짜 많이 터지는 문제 총정리)

운영 서버에 **분명 prod로 실행했는데 local로 잡히는 현상**  
Spring Boot 운영하면서 거의 반드시 한 번은 겪습니다.

에러도 없고 조용히 잘 실행되기 때문에  
원인 찾기가 더 어려운 문제입니다.

실무에서 실제로 자주 발생하는 원인들을  
우선순위 기준으로 정리했습니다.

## 증상

- 운영 서버에 prod로 배포
- 실행 옵션도 prod로 설정
- 그런데 로그에는 local / default 표시

예시 로그:

```text
The following profiles are active: local
```

또는

```text
No active profile set, falling back to default profiles: default
```

## 1. JVM 옵션 오타 (압도적 1위)

가장 흔하고, 가장 빨리 해결되는 원인입니다.

 잘못된 예

```text
-Dspring.profile.active=prod
```

 정답

```text
-Dspring.profiles.active=prod
                ▲ 반드시 복수형
```

Spring Boot는 `spring.profiles.active`만 인식합니다.  
오타는 에러 없이 조용히 무시됩니다.

## 2. JAVA_OPTS 설정했지만 실행 시 사용 안 함

환경변수만 설정하고 실제 실행에 반영하지 않은 경우입니다.

 설정만 하고 끝

```text
export JAVA_OPTS="-Dspring.profiles.active=prod"
```

 실행

```text
java -jar app.jar
```

JAVA\_OPTS 적용 안 됨

 올바른 실행

```text
java $JAVA_OPTS -jar app.jar
```

## 3. JVM 옵션 순서 오류 (-jar 앞/뒤 문제)

JVM 옵션은 반드시 `-jar` 앞에 와야 합니다.

 잘못된 예

```text
java -jar app.jar -Dspring.profiles.active=prod
```

`-jar` 뒤에 둔 `-D` 옵션은 JVM이 인식하지 않습니다. 뒤에 두려면 프로그램 인자로 `--spring.profiles.active=prod`를 씁니다.

 정답

```text
java -Dspring.profiles.active=prod -jar app.jar
```

## 4. application.yml에 local이 기본값으로 설정됨

설정 파일에 이미 active profile이 지정된 경우입니다.

```text
spring:
  profiles:
    active: local
```

JVM 옵션이나 환경 변수가 제대로 전달되면 이 값보다 우선합니다. 반대로 1~3번처럼 옵션이 전달되지 않으면 오류 없이 이 기본값으로 실행됩니다. 그래서 local을 기본값으로 두면 문제를 알아채기 어렵습니다.

## 5. 외부 config 파일이 덮어씀 (운영에서 매우 흔함)

서버에 남아 있는 외부 설정 파일이 원인인 경우입니다.

예:

```text
/config/application.yml
/application.yml
```

Spring Boot는 외부 설정을 내부 설정보다 우선 적용합니다.

이전 배포 파일이 남아 있는 경우 특히 많습니다.

## 6. 쉘 스크립트 내부에서 profile 강제 설정

운영 스크립트에 이미 값이 지정되어 있을 수 있습니다.

예:

```text
SPRING_PROFILES_ACTIVE=local
java -jar app.jar
```

또는

```text
java -Dspring.profiles.active=local -jar app.jar
```

뒤에서 실행되는 값이 최종 적용됩니다.

## 7. 실제로는 다른 애플리케이션이 실행 중

의외로 자주 발생하는 상황입니다.

- 이전 프로세스가 종료되지 않음
- 다른 경로의 jar 실행
- 포트 충돌
- 배포 실패
- systemd / Docker 등에서 기존 컨테이너 실행 중

내가 실행한 앱이 아닌 다른 앱이 떠 있을 수 있습니다.

## 무조건 확인해야 하는 진실 로그

서버 시작 시 아래 문구가 기준입니다:

```text
The following profiles are active: prod
```

또는

```text
No active profile set, falling back to default profiles: default
```

로그에 나온 값이 실제 적용된 profile입니다.

## 가장 안전한 실행 방법 (권장)

### JVM 옵션 방식

```text
java \
-Dspring.profiles.active=prod \
-Dserver.port=8093 \
-jar app.jar
```

### 환경변수 방식 (Spring Boot 공식 권장)

```text
SPRING_PROFILES_ACTIVE=prod java -jar app.jar
```

## 한 줄 핵심 정리

>  prod로 실행했는데 local로 뜬다  
> 대부분은 설정이 적용되지 않았거나 다른 설정이 덮어쓴 것

## 마무리

이 문제는 단순하지만 운영에서는 매우 치명적입니다.  
특히 DB, 외부 API, 인증 설정 등이 달라질 수 있기 때문입니다.

배포 후 반드시 로그로 profile을 확인하는 습관을 추천합니다.
