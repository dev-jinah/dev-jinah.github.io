---
title: "Maven and Gradle: how they differ, and when to switch"
description: "Both fetch libraries and build your project. The differences in speed and style, and when there is no need to change."
category: java-spring
date: 2021-01-01
updated: 2027-01-01
period: half
---

When I first learned Gradle, I wrote in my notes: "Builds are 10 to 100 times faster than Maven." Looking at it now, I left out the conditions.

## They do the same job

Both download the libraries you need, compile, run the tests and produce something you can deploy. Both also find the libraries that your libraries depend on.

Maven uses XML.

```xml
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-web</artifactId>
</dependency>
```

Gradle uses Groovy or Kotlin.

```groovy
dependencies {
    implementation 'org.springframework.boot:spring-boot-starter-web'
    testImplementation 'org.springframework.boot:spring-boot-starter-test'
}
```

Length is not the important difference. In Maven you fill in settings for a fixed sequence of steps. In Gradle you write the steps as code.

- Maven projects all look alike. To do something unusual, you need a plugin.
- Gradle lets you write what you want directly. Projects look less alike as a result, and the build file becomes code that someone has to read and maintain.

## Where does "100 times" come from?

In [the comparison Gradle publishes](https://gradle.org/gradle-and-maven-performance/), the biggest gaps appear in large projects that use the build cache. If a result already exists, it is not built again. For a full build from scratch the gap is much smaller. Keep in mind, too, that Gradle did the measuring.

For a small project with one module, the difference may be a few seconds. If you are curious, time your own. Measure a build after changing one line separately from a full build. The first one is what you wait for all day.

## Dependency scopes

You meet `implementation` and `api` for the first time in Gradle. A library added with `implementation` is not visible when other modules compile against yours. You can replace it without recompiling them, which helps when there are many modules.

## Everyday commands

```bash
# Maven
./mvnw clean package
./mvnw dependency:tree

# Gradle
./gradlew build
./gradlew dependencies --configuration runtimeClasspath
```

`mvnw` and `gradlew` download and run the version chosen for the project. Always use them, so that the result does not depend on what each person has installed.

When versions conflict, look at the dependency list first. If the same library arrives in two versions, Maven picks the nearer one and Gradle picks the higher one by default. Changing tools can change the versions you actually run.

## Should you switch?

- Is the time you wait for builds really a problem?
- Do you have many modules, or unusual build steps?
- Is there someone on the team who can fix the build file when it breaks?

If the answer is no each time, stay with what you have. If you do switch, compare the dependency lists before and after, and check every library whose version changed.
