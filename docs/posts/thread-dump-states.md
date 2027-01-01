---
title: "스레드 덤프에 WAITING이 가득하면 장애일까"
description: "멈춰 있는 스레드가 많다고 문제는 아니다. 정상인 대기와 막힌 대기를 구별하고, 이름만 보고 누가 일하는지 알아내는 방법."
category: java-spring
date: 2025-07-01
updated: 2027-01-01
period: half
---

서버가 느려져 스레드 덤프를 떴다. 스레드가 수백 개이고 대부분 멈춰 있다. 문제를 찾은 것 같지만, 건강한 서버에서 떠도 거의 같은 모습이다.

## 한 번 말고 세 번 뜬다

```bash
for i in 1 2 3; do
  jcmd <pid> Thread.print > dump-$i.txt
  sleep 10
done

grep -hoE 'java.lang.Thread.State: \w+' dump-1.txt | sort | uniq -c
```

덤프는 사진 한 장이다. 사진 한 장으로는 잠깐 멈춘 것인지 계속 멈춘 것인지 알 수 없다. 10초 간격으로 세 번 떠서 같은 스레드가 같은 줄에 있는지 본다.

## 상태보다 어디에서 기다리는지를 본다

작은 프로그램으로 네 가지 상황을 만들어 봤다.

**할 일이 없어서 쉬는 스레드.** 정상이다.

```text
"batch-worker" #18 ... waiting on condition
   java.lang.Thread.State: WAITING (parking)
	at jdk.internal.misc.Unsafe.park(Native Method)
	- parking to wait for <0x...> (a ...AbstractQueuedSynchronizer$ConditionObject)
```

스레드 풀의 스레드는 일이 올 때까지 이렇게 기다린다. 몇 개가 있어도 괜찮다.

**잠금을 기다리는 스레드.** 살펴봐야 한다.

```text
"order-0" #20 ... waiting for monitor entry
   java.lang.Thread.State: BLOCKED (on object monitor)
	at OrderService.lambda$0(OrderService.java:6)
	- waiting to lock <0x...> (a java.lang.Object)
```

`waiting to lock` 뒤의 주소를 덤프에서 찾으면 그 잠금을 쥔 스레드가 `locked <같은 주소>`로 나온다. 고쳐야 할 곳은 기다리는 쪽보다 쥐고 있는 쪽이다. 이 시험에서는 잠금을 쥔 채 `sleep`하는 스레드 하나가 셋을 막고 있었다.

**CPU를 쓰는 스레드.** 상태는 `RUNNABLE`이다.

```text
"busy" #23 ... cpu=3195.52ms elapsed=3.22s
```

Java 11부터는 스레드마다 쓴 CPU 시간이 함께 나온다. 3.22초 동안 살아서 3.19초를 썼으니 쉬지 않고 계산하고 있다. 세 번의 덤프에서 이 숫자가 계속 크게 늘어나는 스레드를 찾는다.

**답을 기다리는 스레드.** 이것도 `RUNNABLE`로 보일 수 있다. 네트워크를 읽는 중이면 `socketRead`나 `poll` 같은 이름이 맨 위에 있다. 바쁜 것처럼 보이지만 CPU는 쓰지 않는다. 여러 스레드가 같은 외부 주소의 답을 기다리고 있다면 느린 쪽은 바깥이다.

## 읽는 순서

1. 덤프 끝에 데드락이 표시됐는지 본다.
2. 요청을 처리하는 스레드가 몇 개나 일하고 있는지 센다.
3. 일하는 스레드들이 같은 줄에 모여 있는지 본다.
4. 모여 있다면 그 줄이 잠금인지, 커넥션 풀인지, 외부 호출인지 확인한다.

요청 스레드가 모두 `getConnection`에서 기다린다면 스레드 문제가 아닌 커넥션 문제다.

## 이름이 단서다

로그나 덤프에서 가장 먼저 보이는 것은 스레드의 이름이다.

| 이름 | 하는 일 |
|---|---|
| `http-nio-8080-exec-3` | Tomcat이 받은 요청 |
| `HikariPool-1 housekeeper` | 커넥션 풀 관리 |
| `pool-2-thread-1`, `Executor-4` | 이름을 짓지 않은 풀. 누구인지 모른다 |

세 번째가 문제다. 로그에 `Executor-4`가 나오면 배치인지 쿠폰 발급인지 코드를 뒤져야 한다. 풀을 만들 때 이름을 지어 주면 그 시간이 없어진다.

```java
@Bean
ThreadPoolTaskExecutor couponExecutor() {
    ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
    executor.setCorePoolSize(4);
    executor.setThreadNamePrefix("coupon-");
    return executor;
}
```

"설정은 10개인데 로그에는 3개만 보인다"는 질문도 이름으로 풀린다. 풀의 크기는 한도이고, 일이 세 개뿐이면 세 개만 나온다. 이름이 다른 스레드가 섞여 있다면 서로 다른 풀을 하나로 세고 있었던 것이다.

## GC 로그도 함께 본다

10초마다 짧은 GC가 일어난다는 것만으로는 문제가 아니다. 한 번에 몇 밀리초 멈추는지, Full GC 뒤에 남는 메모리가 계속 늘어나는지를 본다. 둘 다 괜찮다면 느린 이유는 다른 곳에 있다.

덤프에는 요청 내용이나 주소가 들어 있을 수 있다. 바깥에 보내거나 올리기 전에 확인한다.
