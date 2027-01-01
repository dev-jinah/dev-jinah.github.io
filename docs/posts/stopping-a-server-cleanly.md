---
title: "포트가 이미 사용 중이라면: 서버를 안전하게 종료하는 법"
description: "급한 마음에 kill -9를 쓰면 처리하던 일이 함께 사라진다. 배포할 때마다 생기는 포트 충돌과 끊긴 요청을 한 번에 없애는 순서."
category: infra
date: 2025-07-01
updated: 2027-01-01
period: half
---

애플리케이션을 시작하면 `Port 8080 was already in use`라고 나온다. 누가 쓰고 있는지 찾는다.

```bash
# Linux, macOS
lsof -nP -iTCP:8080 -sTCP:LISTEN

# Windows
netstat -ano | findstr LISTENING | findstr :8080
```

내 PC에서라면 끄고 다시 시작하면 된다. 서버에서 배포할 때마다 이 오류가 나온다면 다른 문제다. 앞의 프로그램이 아직 끝나지 않았는데 새것을 시작하고 있다는 뜻이다.

## kill과 kill -9는 다르다

| 명령 | 프로그램이 받는 것 | 정리할 기회 |
|---|---|---|
| `kill` | "끝내 주세요"(SIGTERM) | 있다 |
| `kill -9` | 없음. 운영체제가 바로 없앤다 | 없다 |

종료할 때 한 줄을 출력하는 Java 프로그램으로 시험했다. `kill`에서는 그 줄이 나오고 종료 코드가 143이었다. `kill -9`에서는 아무것도 나오지 않고 137로 끝났다.

`kill -9`로 끝내면 처리하던 요청이 끊긴다. 배치가 어디까지 했는지 기록하지 못한다. 메모리에 모아 둔 로그와 메시지도 사라진다.

## 받은 요청은 끝내고 나간다

```yaml
server:
  shutdown: graceful
spring:
  lifecycle:
    timeout-per-shutdown-phase: 30s
```

`graceful`은 새 요청을 받지 않고, 처리하던 요청이 끝나기를 기다린다. 30초가 지나면 그만 기다린다. Spring Boot 3.4부터는 이것이 기본값이다. 그 전 버전이라면 직접 켠다.

웹 요청만 해당한다. 직접 만든 스레드 풀은 따로 정해야 한다. `ThreadPoolTaskExecutor`라면 `setWaitForTasksToCompleteOnShutdown(true)`와 기다릴 시간을 함께 설정한다. 몇 분씩 걸리는 배치는 끝나기를 기다리기보다 중간에 멈춰도 이어서 할 수 있게 만든다.

## 끝난 것을 확인하고 시작한다

```bash
#!/usr/bin/env bash
set -euo pipefail

pid=$(cat app.pid)
kill "$pid"

for _ in $(seq 40); do
  kill -0 "$pid" 2>/dev/null || exit 0
  sleep 1
done

echo "still running after 40s: $pid" >&2
jcmd "$pid" Thread.print > "stuck-$pid.txt" || true
exit 1
```

`kill`은 신호만 보내고 바로 돌아온다. `kill` 다음 줄에 바로 시작 명령을 쓰거나 `sleep 5`를 넣은 스크립트에서 포트 충돌이 생기는 이유다. 어떤 날은 5초로 부족하다. 프로세스가 사라졌는지 확인한 뒤 넘어간다.

끝나지 않으면 바로 `-9`를 쓰지 않는다. 스레드 덤프를 먼저 남긴다. 왜 끝나지 않는지 알 수 있는 마지막 기회다. 기다리는 시간은 애플리케이션에 준 30초보다 길어야 한다.

## 직접 만들지 않아도 된다

리눅스 서버라면 systemd가 이 일을 해 준다.

```ini
[Service]
ExecStart=/usr/bin/java -jar /app/app.jar
SuccessExitStatus=143
TimeoutStopSec=45
Restart=on-failure
```

끝날 때까지 기다리고, 45초를 넘기면 강제로 끝내고, 갑자기 죽으면 다시 시작한다. `SuccessExitStatus=143`을 적어야 정상 종료를 실패로 기록하지 않는다.

시작하는 스크립트에서 Java를 부를 때는 `exec java -jar ...`로 쓴다. `exec`가 없으면 신호를 쉘이 받고 Java에는 전달되지 않을 수 있다. 컨테이너에서 종료가 늘 10초씩 걸리다가 강제로 끝난다면 이 경우를 의심한다.

## 서버가 여러 대일 때

순서가 하나 더 필요하다. 앞단에서 먼저 빼고, 그다음 종료한다.

1. 로드 밸런서에서 서버를 뺀다.
2. 새 요청이 오지 않을 때까지 몇 초 기다린다.
3. `kill`을 보내고 끝나기를 기다린다.
4. 새 버전을 시작하고 상태 확인이 성공하면 다시 넣는다.

1번과 3번의 순서가 바뀌면 그 몇 초 동안의 요청이 실패한다. 배포할 때마다 오류가 조금씩 보인다면 여기부터 확인한다.

## 확인하는 방법

10초 걸리는 요청을 하나 보내 놓고 배포해 본다. 그 요청이 정상으로 끝나고, 배포하는 동안 계속 보낸 다른 요청에 오류가 없으면 된다.
