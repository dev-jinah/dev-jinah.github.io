---
title: "From copying WAR files by hand to Jenkins"
description: "Uncomment, build, rename, copy to the server. Writing down the manual steps shows you what to automate first."
category: infra
date: 2021-01-01
updated: 2027-01-01
period: half
---

Write down the steps of a manual deploy and it usually looks like this.

1. In the settings file, comment out the development address and uncomment the production one.
2. Build the front end and pack it into a WAR with the server.
3. Rename the file to `ROOT.war`.
4. Log in to the server, make a folder with today's date and upload it.
5. Copy it into the container.
6. Refresh the browser and check the change.

It is a good way to learn, because you can see everything that happens. The trouble comes on a busy day.

## Where mistakes happen

- Miss one comment in step 1, and the production server connects to the development database.
- Build on your own PC, and code you never committed goes out with it.
- Files copied into a container in step 5 disappear when the container is created again.
- When the one person who knows how is on holiday, nobody can deploy.

Memorizing the steps does not prevent these. You have to remove the steps where mistakes can happen.

## First, take the settings out of the code

Do this before you install Jenkins.

```yaml
# application.yml
file:
  upload-dir: ${UPLOAD_DIR:./uploads}
spring:
  datasource:
    url: ${DB_URL}
```

If values that differ by environment come from outside, there are no comments to switch. You can put the same file on development and production, and what you tested is what you ship.

Give passwords no default. It is safer to fail at startup when the value is missing.

## Second, build an image and stop copying into containers

```dockerfile
FROM eclipse-temurin:21-jre
WORKDIR /app
COPY build/libs/app.jar app.jar
USER 1000
ENTRYPOINT ["java", "-jar", "app.jar"]
```

Do not copy files into a running container. Build a new image that already has them. Tag it with the commit, and you always know what is running. To go back, run the previous tag. The image does the job the dated folders used to do.

## Third, write the steps in a file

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

Keep the `Jenkinsfile` in Git with the code. It is hard to tell who changed a job set up in the Jenkins screen, and it is lost if the server breaks.

Put the tests first. If they fail, nothing after them runs. On GitHub you can build the same sequence with GitHub Actions. The steps matter more than the tool.

## Branches and deploys

- On a working branch, stop after the tests.
- After a merge, deploy to the development server automatically.
- For production, a person presses the button. Everything after that is automatic.

Whether production should be fully automatic depends on how far you trust your tests. There is no hurry.

## What remains after you automate

- Call a health check address when the deploy finishes. Moving a file is not the same as having a working service.
- Practice going back. An emergency is a bad time to try it for the first time.
- Keep the manual steps written down. Jenkins has bad days too.

You do not have to change everything at once. Taking the settings out of the code already removes a large share of the mistakes.
