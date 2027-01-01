---
title: "서버가 두 대가 되면 배치도 두 번 돈다: 스케줄 작업을 한 번만 실행하기"
description: "Timer부터 @Scheduled, 서버 간 잠금까지. 필기에 적은 @Synchronized 예제가 왜 부족한지 살펴보고 ShedLock으로 바꿔 본다."
category: batch-messaging
date: 2023-02-02
updated: 2027-01-01
origin: ["https://it1jina.tistory.com/237", "https://it1jina.tistory.com/238", "https://it1jina.tistory.com/239", "https://it1jina.tistory.com/242"]
---

2023년 1월 말부터 사흘 동안 스케줄링과 Lock을 정리했다. 글 네 편을 이어서 읽으면 결국 질문 하나로 모인다. 정해진 시간에 도는 작업을 어떻게 딱 한 번만 실행할 것인가?

## Java의 기본 도구

`Timer`는 스레드 하나로 모든 작업을 처리한다. 작업 하나가 예외를 던지면 나머지도 멈춘다. 지금은 `ScheduledExecutorService`를 쓴다.

```java
ScheduledExecutorService executor = Executors.newScheduledThreadPool(1);

executor.scheduleAtFixedRate(() -> {
    try {
        sendPendingMessages();
    } catch (Exception e) {
        log.error("예약 작업 실패", e);   // 잡지 않으면 다음 실행이 없다
    }
}, 0, 1, TimeUnit.SECONDS);
```

필기에 없던 부분이 `try`와 `catch`다. 이 메서드로 등록한 작업은 예외를 한 번 던지면 그 뒤로 실행되지 않는다. 아무 알림도 없어서 늦게 발견하기 쉽다.

## Spring의 @Scheduled

설정 클래스에 `@EnableScheduling`을 붙이면 메서드에 시간을 적는 것으로 끝난다.

| 설정 | 기준 |
| --- | --- |
| `fixedRate = 5000` | 시작하고 5초 뒤에 다시 시작 |
| `fixedDelay = 5000` | 끝나고 5초 뒤에 다시 시작 |
| `cron = "0 0 3 * * *"` | 매일 새벽 3시 |

cron을 쓸 때는 시간대도 적는 편이 안전하다. 서버가 UTC로 돌고 있으면 새벽 3시가 한국의 정오가 된다.

```java
@Scheduled(cron = "0 0 3 * * *", zone = "Asia/Seoul")
```

필기에는 "기본적으로 동시에 여러 작업이 실행될 수 있다"고 적었다. 실제로는 반대에 가깝다. Spring Boot의 기본 스케줄러는 스레드가 하나다. 오래 걸리는 작업이 있으면 다른 작업이 제시간에 시작하지 못한다.

```yaml
spring:
  task:
    scheduling:
      pool:
        size: 4
```

가상 스레드를 켜면 이야기가 또 달라진다. 이 경우 스레드 풀 설정은 쓰이지 않고, `fixedRate`나 `cron` 작업은 이전 실행이 끝나기 전에 겹쳐 실행될 수 있다.

## 필기의 예제가 부족한 이유

2023년에는 이렇게 막으려고 했다.

```java
@Scheduled(fixedRate = 5000)
@Synchronized("lockName")
public void scheduleTaskWithLock() { ... }
```

`@Synchronized`는 Spring이 아니라 Lombok의 기능이다. `synchronized` 블록으로 바뀌고, 같은 이름의 필드도 직접 만들어 두어야 한다. 무엇보다 JVM 하나 안에서만 통한다. 서버가 두 대면 두 대 모두 실행한다. 메시지를 보내는 작업이라면 고객은 같은 메시지를 두 번 받는다.

## 여러 서버에서 한 번만

그 주의 다른 글에는 DB 테이블, ZooKeeper, Consul, Hazelcast, 메시지 큐까지 방법을 길게 적었다. 이미 DB를 쓰는 서비스라면 DB부터 시작하는 것이 가장 간단하다.

다만 필기의 순서에는 빈틈이 있다. 테이블을 조회해서 Lock이 없으면 저장한다고 적었는데, 두 서버가 동시에 조회하면 둘 다 없다고 판단한다. 확인과 저장을 한 문장으로 끝내야 한다.

```sql
UPDATE job_lock
   SET locked_until = NOW() + INTERVAL 10 MINUTE, locked_by = 'server-1'
 WHERE name = 'send-messages' AND locked_until < NOW();
-- 바뀐 행이 1이면 실행하고, 0이면 건너뛴다
```

만료 시간도 꼭 필요하다. Lock을 잡은 서버가 죽으면 풀어 줄 곳이 없다.

## ShedLock

이 일을 대신 해 주는 라이브러리가 ShedLock이다.

```sql
CREATE TABLE shedlock (
    name       VARCHAR(64)  NOT NULL PRIMARY KEY,
    lock_until TIMESTAMP(3) NOT NULL,
    locked_at  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    locked_by  VARCHAR(255) NOT NULL
);
```

```java
@Configuration
@EnableScheduling
@EnableSchedulerLock(defaultLockAtMostFor = "10m")
public class SchedulerConfig {

    @Bean
    public LockProvider lockProvider(DataSource dataSource) {
        return new JdbcTemplateLockProvider(
            JdbcTemplateLockProvider.Configuration.builder()
                .withJdbcTemplate(new JdbcTemplate(dataSource))
                .usingDbTime()      // 서버마다 다른 시계 대신 DB 시간을 쓴다
                .build());
    }
}
```

```java
@Scheduled(cron = "0 */5 * * * *", zone = "Asia/Seoul")
@SchedulerLock(name = "send-messages", lockAtMostFor = "4m", lockAtLeastFor = "30s")
public void sendMessages() { ... }
```

- `lockAtMostFor`는 서버가 죽었을 때 Lock이 풀리는 시간이다. 작업이 이보다 길어지면 다른 서버가 또 실행할 수 있으니 넉넉하게 잡는다.
- `lockAtLeastFor`는 작업이 금방 끝나도 Lock을 유지하는 시간이다. 서버 시계가 조금 어긋나 있을 때 두 번 도는 것을 막는다.

ShedLock은 Lock을 얻지 못한 서버를 기다리게 하지 않는다. 그 회차를 건너뛸 뿐이다.

## 다른 방법은 언제 쓸까

| 방법 | 어울리는 경우 |
| --- | --- |
| DB, ShedLock | 이미 DB가 있고 몇 분 간격으로 도는 작업 |
| Redis, [Redisson](./redisson-distributed-lock) | Redis가 있고 요청 단위로 잠가야 할 때 |
| ZooKeeper, etcd, Consul | 이미 운영 중이고 리더 선출이 필요할 때 |
| Quartz 클러스터 | 작업을 실행 중에 추가하고 이력도 관리할 때 |
| 쿠버네티스 CronJob, EventBridge Scheduler | 작업을 웹 서버에서 떼어 낼 때 |

필기에 있던 Hazelcast의 `getLock()`은 4.0에서 사라졌다. 대신 나온 `FencedLock`은 5.5부터 오픈소스 버전에서 쓸 수 없으니 새로 도입한다면 라이선스를 먼저 확인해야 한다.

## Lock만 믿지 않기

Lock이 있어도 작업이 두 번 도는 경우는 생긴다. GC로 오래 멈췄다가 돌아왔을 때 이미 만료 시간이 지났을 수 있다. 사람이 배치를 다시 돌리기도 한다.

그래서 작업 자체가 두 번 실행돼도 괜찮게 만든다.

```sql
CREATE UNIQUE INDEX uk_send ON message_log (campaign_id, customer_id);
```

보내기 전에 이 테이블에 먼저 기록하고, 이미 있으면 보내지 않는다. Lock은 겹치는 일을 줄이고, 중복을 끝까지 막는 것은 유일 키의 몫이다.

## 참고 자료

- [ShedLock](https://github.com/lukas-krecan/ShedLock)
- [Spring Boot: Task Execution and Scheduling](https://docs.spring.io/spring-boot/reference/features/task-execution-and-scheduling.html)
- [Hazelcast: FencedLock](https://docs.hazelcast.com/hazelcast/5.5/data-structures/fencedlock)
