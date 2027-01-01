---
title: "Maven과 Gradle, 무엇이 다르고 언제 바꿀까"
description: "둘 다 라이브러리를 받고 프로젝트를 빌드한다. 속도와 설정 방식의 차이, 그리고 바꾸지 않아도 되는 경우."
category: java-spring
date: 2021-01-01
updated: 2027-01-01
period: half
---

처음 Gradle을 배울 때 필기에 이렇게 적었다. "빌드 속도가 Maven보다 10배에서 100배 빠르다." 지금 보면 조건을 빼고 적은 말이다.

## 하는 일은 같다

두 도구 모두 필요한 라이브러리를 받아 오고, 코드를 컴파일하고, 테스트하고, 배포할 파일을 만든다. 라이브러리가 쓰는 또 다른 라이브러리까지 찾아 온다.

Maven은 XML로 적는다.

```xml
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-web</artifactId>
</dependency>
```

Gradle은 Groovy나 Kotlin으로 적는다.

```groovy
dependencies {
    implementation 'org.springframework.boot:spring-boot-starter-web'
    testImplementation 'org.springframework.boot:spring-boot-starter-test'
}
```

짧다는 것보다 중요한 차이가 있다. Maven은 정해진 순서에 설정을 채우는 방식이고, Gradle은 작업을 코드로 만드는 방식이다.

- Maven은 어느 프로젝트를 열어도 모양이 비슷하다. 특별한 일을 시키려면 플러그인이 필요하다.
- Gradle은 원하는 일을 바로 적을 수 있다. 그만큼 프로젝트마다 모양이 달라지고, 빌드 파일도 읽고 관리할 코드가 된다.

## 100배는 어디서 나온 말인가

[Gradle이 공개한 비교](https://gradle.org/gradle-and-maven-performance/)를 보면 가장 큰 차이는 큰 프로젝트에서 빌드 캐시를 쓸 때 나온다. 이미 만든 결과가 있으면 다시 만들지 않는다. 처음부터 모두 빌드하는 경우에는 차이가 훨씬 작다. Gradle 쪽에서 측정한 결과라는 점도 생각해야 한다.

모듈이 하나뿐인 작은 프로젝트라면 몇 초 차이일 수 있다. 궁금하면 내 프로젝트에서 재 본다. 코드 한 줄을 고친 뒤의 빌드와 처음부터 하는 빌드를 따로 잰다. 매일 기다리는 시간은 앞의 것이다.

## 의존성 범위

`implementation`과 `api`의 차이는 Gradle에서 처음 만난다. `implementation`으로 넣은 라이브러리는 나를 쓰는 다른 모듈이 컴파일할 때 보이지 않는다. 안쪽에서 쓰는 라이브러리를 바꿔도 다른 모듈을 다시 컴파일하지 않아도 된다. 모듈이 여러 개일 때 도움이 된다.

## 자주 쓰는 명령

```bash
# Maven
./mvnw clean package
./mvnw dependency:tree

# Gradle
./gradlew build
./gradlew dependencies --configuration runtimeClasspath
```

`mvnw`와 `gradlew`는 프로젝트에 정해 둔 버전을 내려받아 실행한다. 설치된 버전에 따라 결과가 달라지지 않도록 늘 이쪽을 쓴다.

버전이 충돌하면 의존성 목록부터 본다. 같은 라이브러리가 두 버전으로 들어올 때 Maven은 가까운 쪽을, Gradle은 기본으로 높은 버전을 고른다. 도구를 바꾸면 실제로 쓰는 버전이 달라질 수 있다는 뜻이다.

## 바꿀지 정하는 기준

- 빌드를 기다리는 시간이 실제로 불편한가?
- 모듈이 여러 개이고 빌드에 특별한 작업이 많은가?
- 문제가 생겼을 때 빌드 파일을 고칠 수 있는 사람이 팀에 있는가?

모두 아니라면 지금 쓰는 도구에 머무는 편이 낫다. 바꾸기로 했다면 바꾸기 전후의 의존성 목록을 비교해서 버전이 달라진 라이브러리를 확인한다.
