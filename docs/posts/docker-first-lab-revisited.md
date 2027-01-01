---
title: "Docker 첫 실습 다시 보기: privileged와 docker.sock이 위험한 이유"
description: "CentOS 컨테이너 안에 데이터베이스와 톰캣을 설치했던 실습. 왜 그렇게 했는지 이해하고 지금의 방법으로 바꿔 본다."
category: infra
date: 2021-01-01
updated: 2027-01-01
period: half
---

2021년 필기에 Docker를 처음 배우며 적은 명령이 남아 있다.

```bash
docker run -it -d --privileged=true \
  -p 3306:3306 \
  -v /var/run/docker.sock:/var/run/docker.sock \
  --name my-centos centos:latest /sbin/init
```

CentOS 컨테이너를 만들고 그 안에 MariaDB를 설치한 다음, 다른 컨테이너에는 톰캣을 설치했다. 리눅스 서버 한 대를 만들듯이 쓴 것이다. 옵션 하나하나에 이유가 있었지만 지금 보면 모두 바꿔야 한다.

## 왜 /sbin/init과 privileged가 필요했을까

`systemctl start mariadb`를 쓰고 싶었기 때문이다. 그러려면 컨테이너 안에서 systemd가 돌아야 하고, systemd는 일반 컨테이너가 갖지 못한 권한을 요구한다. 검색하면 `--privileged`를 붙이라는 답이 나온다.

컨테이너는 작은 서버보다 프로세스 하나를 감싼 상자에 가깝다. 데이터베이스 컨테이너라면 데이터베이스만 실행하면 된다. 그러면 systemd도 특별한 권한도 필요 없다.

## privileged는 벽을 거의 없앤다

이 옵션을 켜면 컨테이너가 서버의 장치에 모두 접근할 수 있다. 그 안에서 관리자 권한을 얻은 사람은 서버 전체를 차지할 수 있다고 봐야 한다. 안 되던 것이 되니 편하지만, 컨테이너로 나눠 둔 의미가 없어진다.

특정 권한이 꼭 필요하면 `--cap-add`로 그것만 더한다.

## docker.sock은 더 조용히 위험하다

`/var/run/docker.sock`은 Docker에 명령을 내리는 통로다. 이것을 컨테이너에 연결하면 그 안에서 새 컨테이너를 마음대로 만들 수 있다. 예를 들어 이렇게 할 수 있다.

```bash
docker run -v /:/host -it alpine chroot /host
```

서버의 디스크 전체를 연결한 컨테이너가 생긴다. [OWASP의 Docker 보안 문서](https://cheatsheetseries.owasp.org/cheatsheets/Docker_Security_Cheat_Sheet.html)는 소켓을 넘겨주는 것을 서버의 관리자 권한을 제한 없이 주는 것과 같다고 설명하고, 첫 번째 규칙으로 금지한다.

데이터베이스 컨테이너에는 아무 쓸모가 없는 옵션이다. 어디선가 복사해 온 명령에 함께 들어 있었을 가능성이 크다. 이유를 모르는 옵션은 빼고 실행해 보는 습관이 필요하다.

## centos:latest는 이제 쓰지 않는다

CentOS Linux 8은 2021년 말에, 7은 2024년 6월에 지원이 끝났다. 더 이상 보안 업데이트가 없다. `latest`라는 이름도 가장 새로운 것이라는 보장이 없다. 어떤 버전인지 적어 두어야 다음 달에도 같은 것이 실행된다.

## 지금 다시 만든다면

운영체제를 받아 설치하지 않고 이미 만들어진 이미지를 쓴다.

```yaml
services:
  app:
    image: tomcat:10.1-jre21-temurin
    ports:
      - "127.0.0.1:8080:8080"
    volumes:
      - ./build/libs/app.war:/usr/local/tomcat/webapps/ROOT.war:ro
    environment:
      DB_URL: jdbc:mariadb://db:3306/shop
    depends_on:
      db:
        condition: service_healthy

  db:
    image: mariadb:11.8
    env_file: db.env
    volumes:
      - db-data:/var/lib/mysql
    healthcheck:
      test: ["CMD", "healthcheck.sh", "--connect", "--innodb_initialized"]
      interval: 5s
      retries: 10

volumes:
  db-data:
```

```bash
docker compose up -d
docker compose logs -f app
docker compose down
```

필기에서 세 단계로 나눠 연습한 내용이 파일 하나에 들어간다.

- 두 컨테이너는 이름으로 서로를 찾는다. 주소가 `db`인 이유다. `localhost`라고 쓰면 자기 자신을 가리킨다.
- 데이터베이스 포트는 밖으로 열지 않는다. 앱에서만 접속하면 된다.
- 데이터는 볼륨에 남는다. `down`으로 지워도 다시 올리면 그대로 있다. `down -v`는 데이터까지 지운다.
- 비밀번호는 `db.env`에 두고 Git에 올리지 않는다.
- `healthcheck`가 있어서 데이터베이스가 준비된 뒤에 앱이 시작된다.

## 그 실습이 쓸모없었을까

직접 설치해 보면 이미지 안에서 무슨 일이 일어나는지 알게 된다. 포트 연결과 폴더 공유도 그때 익힌 것이다. 배우는 순서로는 나쁘지 않다. 다만 배우려고 쓴 명령이 그대로 서버에 올라가지 않게 한다.
