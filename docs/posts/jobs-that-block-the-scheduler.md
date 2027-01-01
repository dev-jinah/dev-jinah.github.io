---
title: "작업 하나 때문에 모든 스케줄이 멈췄다면: Quartz 스레드 풀 다시 보기"
description: "매분 돌던 작업이 모두 멈췄을 때 의심할 곳. 예전에 쓴 글의 설명이 틀린 부분도 함께 바로잡는다."
category: batch-messaging
date: 2026-01-16
updated: 2027-01-01
origin: ["https://velog.io/@jahappy/Quartz-%EC%8A%A4%EB%A0%88%EB%93%9C-%ED%92%80-%EA%B3%A0%EA%B0%88-%ED%98%84%EC%83%81-%EB%B0%A9%EC%A7%80-%EB%B0%8F-Batch-%EA%B5%AC%EC%A1%B0-%EA%B0%9C%EC%84%A0"]
---

매분 돌아야 하는 작업이 어느 순간부터 하나도 실행되지 않는다. 오류도 없고 서버도 살아 있다. Quartz의 작업 스레드가 모두 어딘가에 묶여 있을 때 나타나는 모습이다.

## 먼저 바로잡을 것

예전에 이 주제로 쓴 글에는 틀린 설명이 있다. `StatefulJob`을 쓰면 앞의 실행이 끝나기를 기다리는 동안에도 스레드를 차지한다고 적었다.

그렇지 않다. `StatefulJob`이나 지금의 `@DisallowConcurrentExecution`을 쓰면 앞의 실행이 끝날 때까지 트리거가 `BLOCKED` 상태로 남는다. 스레드는 쓰지 않는다. 오히려 느린 작업 하나가 스레드를 모두 차지하지 못하게 막아 주는 설정이다.

`misfireThreshold`의 기본값을 2초라고 적은 것도 틀렸다. 기본값은 60초다.

원인을 잘못 짚으면 안전장치를 떼어 내는 쪽으로 고치게 된다. 그래서 글을 지우지 않고 고쳐 둔다.

## 그러면 무엇이 스레드를 묶는가

- 실행 시간이 주기보다 긴 작업에 동시 실행 금지가 없다. 1분마다 시작하는데 10분이 걸리면 10개가 겹친다. 기본 스레드가 10개이므로 모두 찬다.
- 서로 다른 긴 작업이 같은 시각에 몰려 있다. 정각에 시작하는 작업이 많으면 생긴다.
- 끝나지 않는 작업이 있다. 시간 제한 없이 외부 응답이나 잠금을 기다린다.

동시 실행 금지는 작업 클래스가 아닌 `JobDetail`마다 적용된다는 점도 놓치기 쉽다. 같은 클래스로 고객마다 `JobDetail`을 만들었다면 그 수만큼 동시에 돌 수 있다.

## 확인하는 방법

스레드 덤프를 떠서 Quartz의 작업 스레드가 어디에서 멈춰 있는지 본다. 모두 같은 줄에 있다면 그곳이 원인이다. DB에 저장하는 방식이라면 트리거의 상태도 센다.

```sql
SELECT trigger_state, COUNT(*)
FROM QRTZ_TRIGGERS
GROUP BY trigger_state;
```

`BLOCKED`는 앞의 실행이 아직 끝나지 않았다는 뜻이다. `WAITING`인데 다음 실행 시간이 이미 지났다면 빈 스레드가 없거나 스케줄러가 멈춘 것이다.

## 고치는 순서

**시간 제한을 둔다.** 외부 호출, 쿼리, 잠금을 기다리는 시간에 모두 끝을 정한다. 끝나지 않는 작업이 하나라도 있으면 나머지 방법은 시간을 벌어 줄 뿐이다.

**겹치지 않게 한다.**

```java
@DisallowConcurrentExecution
public class ReportJob extends QuartzJobBean {

    @Override
    protected void executeInternal(JobExecutionContext context) {
        reportService.createDailyReport(Duration.ofMinutes(5));
    }
}
```

**무거운 작업을 나눈다.** 하루 한 번 도는 긴 보고서와 매분 도는 발송 확인이 같은 스레드를 쓰면 보고서가 발송을 막는다. 스케줄러를 둘로 나누고 스레드도 따로 준다.

```properties
# heavy.properties
org.quartz.scheduler.instanceName = heavy
org.quartz.threadPool.threadCount = 2

# light.properties
org.quartz.scheduler.instanceName = light
org.quartz.threadPool.threadCount = 5
```

스레드만 늘리는 것은 마지막에 생각한다. 늘린 만큼 DB 연결도 더 쓰고, 끝나지 않는 작업이 있다면 늘린 스레드도 결국 찬다.

## 밀린 실행은 어떻게 할까

```java
TriggerBuilder.newTrigger()
        .forJob("dailyReport")
        .withSchedule(CronScheduleBuilder
                .cronSchedule("0 * * * * ?")
                .withMisfireHandlingInstructionDoNothing())
        .build();
```

5분 동안 멈췄다가 돌아왔을 때 밀린 것을 어떻게 할지는 업무가 정한다.

- 지금 상태만 맞추면 되는 작업은 건너뛰고 다음 차례부터 한다.
- 빠지면 안 되는 작업은 한 번 바로 실행한다. 이때 작업은 "지난 1분"을 처리하지 말고 "마지막으로 처리한 뒤부터"를 처리해야 한다. 그래야 몇 번을 건너뛰었든 한 번으로 따라잡는다.

두 번째처럼 만들면 놓친 횟수를 세지 않아도 된다.

## 멈춘 것을 빨리 아는 방법

이 장애는 오류를 남기지 않는다. 실패 알림으로는 알 수 없다. 작업마다 마지막으로 성공한 시각을 남기고, 정해진 시간보다 오래되면 알린다. 이 확인은 같은 스케줄러에서 돌리지 않는다. 함께 멈추기 때문이다.
