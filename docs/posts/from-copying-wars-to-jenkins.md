---
title: "WAR 파일을 손으로 옮기던 배포에서 Jenkins까지"
description: "주석을 풀고, 빌드하고, 이름을 바꾸고, 서버에 복사한다. 손으로 하는 배포의 순서를 적어 보면 무엇부터 자동으로 만들지 보인다."
category: infra
date: 2021-01-01
updated: 2027-01-01
period: half
---

손으로 배포하는 순서를 적으면 대개 이런 모양이다.

1. 설정 파일에서 개발용 주소를 주석으로 막고 운영용 주석을 푼다.
2. 화면을 빌드하고 서버와 함께 WAR로 묶는다.
3. 파일 이름을 `ROOT.war`로 바꾼다.
4. 서버에 접속해 오늘 날짜로 폴더를 만들고 올린다.
5. 컨테이너 안으로 복사한다.
6. 브라우저에서 새로고침하고 고친 부분을 확인한다.

처음 배울 때는 좋은 순서다. 무슨 일이 일어나는지 모두 보이기 때문이다. 문제는 바쁜 날에 생긴다.

## 어디에서 실수가 날까

- 1번에서 주석 하나를 덜 풀면 운영 서버가 개발 데이터베이스에 연결된다.
- 내 PC에서 빌드하면 커밋하지 않은 코드가 섞여 올라간다.
- 5번에서 컨테이너 안에 넣은 파일은 컨테이너를 새로 만들면 사라진다.
- 배포하는 방법을 아는 사람이 쉬는 날에는 배포하지 못한다.

순서를 외우는 것으로는 막기 어렵다. 실수할 수 있는 단계를 없애야 한다.

## 첫째, 설정을 코드에서 뺀다

Jenkins를 설치하기 전에 할 일이다.

```yaml
# application.yml
file:
  upload-dir: ${UPLOAD_DIR:./uploads}
spring:
  datasource:
    url: ${DB_URL}
```

환경마다 다른 값을 밖에서 받으면 주석을 바꿀 일이 없어진다. 같은 파일을 개발과 운영에 그대로 올릴 수 있다. 시험한 것과 배포하는 것이 같아진다.

비밀번호는 기본값을 적지 않는다. 값이 없으면 시작하다가 실패하는 편이 안전하다.

## 둘째, 컨테이너에 넣지 말고 이미지로 만든다

```dockerfile
FROM eclipse-temurin:21-jre
WORKDIR /app
COPY build/libs/app.jar app.jar
USER 1000
ENTRYPOINT ["java", "-jar", "app.jar"]
```

실행 중인 컨테이너에 파일을 복사하지 않고 파일이 들어 있는 이미지를 새로 만든다. 이미지에 커밋 번호를 붙이면 지금 무엇이 돌고 있는지 알 수 있고, 예전 번호로 다시 실행하면 되돌릴 수 있다. 날짜로 만든 폴더가 하던 일을 이미지가 대신한다.

## 셋째, 순서를 파일로 적는다

```groovy
pipeline {
    agent any

    stages {
        stage('Test') {
            steps { sh './gradlew test' }
        }
        stage('Build image') {
            steps { sh 'docker build -t registry.example.com/shop:${GIT_COMMIT} .' }
        }
        stage('Push') {
            steps { sh 'docker push registry.example.com/shop:${GIT_COMMIT}' }
        }
        stage('Deploy') {
            when { branch 'main' }
            steps { sh './deploy.sh ${GIT_COMMIT}' }
        }
    }

    post {
        always { junit 'build/test-results/test/*.xml' }
    }
}
```

`Jenkinsfile`을 코드와 함께 Git에 둔다. Jenkins 화면에서 만든 설정은 누가 언제 바꿨는지 알기 어렵고 서버가 망가지면 함께 사라진다.

테스트를 맨 앞에 둔다. 실패하면 뒤의 단계는 실행되지 않는다. GitHub를 쓴다면 GitHub Actions로도 같은 순서를 만들 수 있다. 도구보다 순서가 중요하다.

## 브랜치와 배포

- 작업 브랜치에서는 테스트까지만 한다.
- 합치면 개발 서버에 자동으로 배포한다.
- 운영은 사람이 버튼을 눌러 시작한다. 그 뒤의 일은 모두 자동이다.

운영까지 완전히 자동으로 할지는 테스트를 얼마나 믿을 수 있는지에 달렸다. 서두를 필요는 없다.

## 자동으로 만든 뒤에도 남는 일

- 배포가 끝나면 상태 확인 주소를 불러 본다. 파일을 옮긴 것과 서비스가 사는 것은 다르다.
- 되돌리는 연습을 해 본다. 급할 때 처음 해 보면 늦다.
- 손으로 배포하는 방법도 적어 둔다. Jenkins가 멈추는 날도 있다.

한 번에 다 바꾸지 않아도 된다. 설정을 코드에서 빼는 것만으로도 실수가 크게 줄어든다.
