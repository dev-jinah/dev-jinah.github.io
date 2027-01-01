---
title: "My first Docker exercise, revisited: why privileged and docker.sock are dangerous"
description: "I once installed a database and Tomcat inside CentOS containers. Here is why I did it that way, and how to do it now."
category: infra
date: 2021-01-01
updated: 2027-01-01
period: half
---

My 2021 notes still have the command I wrote while learning Docker.

```bash
docker run -it -d --privileged=true \
  -p 3306:3306 \
  -v /var/run/docker.sock:/var/run/docker.sock \
  --name my-centos centos:latest /sbin/init
```

I created a CentOS container and installed MariaDB inside it, then installed Tomcat in another. I was treating containers as Linux servers. Every option had a reason, and today I would change all of them.

## Why did it need /sbin/init and privileged?

Because I wanted to run `systemctl start mariadb`. That requires systemd inside the container, and systemd wants rights that a normal container does not have. Search for the error and you are told to add `--privileged`.

A container is closer to a box around one process than to a small server. A database container only has to run the database. Then you need neither systemd nor special rights.

## privileged removes most of the wall

With this option, the container can reach every device on the host. Assume that anyone who becomes root inside it can take over the whole machine. It is convenient because things suddenly work, but there is little point left in having a container.

If you really need one particular right, add just that one with `--cap-add`.

## docker.sock is dangerous in a quieter way

`/var/run/docker.sock` is the channel for giving orders to Docker. Mount it in a container, and that container can create any other container it likes. This one, for example:

```bash
docker run -v /:/host -it alpine chroot /host
```

Now there is a container with the host's entire disk attached. [OWASP's Docker security guide](https://cheatsheetseries.owasp.org/cheatsheets/Docker_Security_Cheat_Sheet.html) says that giving access to the socket is the same as giving unrestricted root access to the host, and its first rule is not to do it.

A database container has no use for this option. It most likely came along with a command copied from somewhere. When you do not know why an option is there, try running without it.

## Do not use centos:latest any more

Support for CentOS Linux 8 ended at the end of 2021, and for 7 in June 2024. There are no more security updates. The name `latest` does not promise the newest version either. Write down the version, so that you run the same thing next month.

## How I would build it now

Use ready-made images and do not install onto an operating system yourself.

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

What took three exercises in my notes fits in one file.

- The containers find each other by name, which is why the address is `db`. `localhost` would mean the container itself.
- The database port is not open to the outside. Only the app needs it.
- The data stays in a volume. It survives `down` and is there when you start again. `down -v` deletes it.
- Passwords live in `db.env`, which stays out of Git.
- Thanks to `healthcheck`, the app starts after the database is ready.

## Was the exercise a waste?

Installing things by hand teaches you what goes on inside an image. It is also where I learned to connect ports and share folders. As a way to learn, it was not bad. Just do not let the commands you learned with end up on a server.
