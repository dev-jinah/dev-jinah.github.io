---
title: "Spring Boot에서 Redisson으로 분산 락 구현하기"
description: "Pub/Sub 기반 락과 트랜잭션 커밋 순서까지 챙긴 구현."
category: java-spring
date: 2026-01-21
koOnly: true
origin: ["https://velog.io/@jahappy/Spring-Boot%EC%97%90%EC%84%9C-Redisson%EC%9C%BC%EB%A1%9C-%EB%B6%84%EC%82%B0-%EB%9D%BD-%EA%B5%AC%ED%98%84%ED%95%98%EA%B8%B0"]
---

지난 포스팅에서 왜 우리가 **etcd** 대신 **Redis**를 선택했는지, 그리고 Redis의 강력한 성능과 자료구조에 대해 알아보았습니다. 오늘은 그 연장선에서, Redis를 활용해 분산 환경의 고질적인 문제인 '동시성 제어'를 어떻게 우아하게 해결할 수 있는지 알아보겠습니다.

## 1. 왜 Lettuce가 아니라 Redisson인가?

Spring Boot의 기본 Redis 클라이언트는 **Lettuce**입니다. 하지만 분산 락을 구현할 때는 **Redisson**을 사용하는 것이 사실상 표준(Standard)입니다. 그 이유는 무엇일까요?

### 스핀 락(Spin Lock) vs Pub/Sub

- Lettuce: `setnx` 명령어를 이용해 락을 획득할 때까지 계속해서 Redis에 요청을 보내는 **스핀 락** 방식입니다. 이는 Redis 서버에 엄청난 부하를 줍니다.
- Redisson: Redis의 **Pub/Sub** 기능을 이용합니다. 락이 해제될 때까지 대기하다가, 해제 알림을 받으면 그때 락 획득을 시도합니다. 네트워크 부하가 획기적으로 줄어듭니다.

### 타임아웃 처리

- Redisson은 락 획득 대기 시간(waitLimit)과 락 임대 시간(leaseTime)을 직관적으로 설정할 수 있어, 무한 루프나 데드락(Deadlock) 방지가 훨씬 쉽습니다.

## 2. 프로젝트 설정 (Spring Boot)

### 의존성 추가 (build.gradle)

```gradle
dependencies {
    // Redisson Spring Boot Starter
    implementation 'org.redisson:redisson-spring-boot-starter:3.23.2'
}
```

### Redisson 설정 (Config)

```java
@Configuration
public class RedissonConfig {
    @Value("${spring.data.redis.host}")
    private String redisHost;

    @Value("${spring.data.redis.port}")
    private int redisPort;

    @Bean
    public RedissonClient redissonClient() {
        Config config = new Config();
        config.useSingleServer().setAddress("redis://" + redisHost + ":" + redisPort);
        return Redisson.create(config);
    }
}
```

## 3. 분산 락 구현 (핵심 로직)

재고 감소 시스템처럼 동시성이 중요한 비즈니스 로직에 분산 락을 적용해 보겠습니다.

```java
@Service
@RequiredArgsConstructor
@Slf4j
public class StockService {

    private final RedissonClient redissonClient;
    private final StockRepository stockRepository;

    public void decreaseStock(Long id, Long quantity) {
        // 1. 락의 이름을 설정 (보통 대상의 식별자 포함)
        RLock lock = redissonClient.getLock("stock_lock:" + id);

        try {
            // 2. 락 획득 시도 (대기 시간 10초, 락 점유 시간 1초)
            boolean available = lock.tryLock(10, 1, TimeUnit.SECONDS);

            if (!available) {
                log.warn("락 획득 실패: {}", id);
                return;
            }

            // 3. 비즈니스 로직 수행
            Stock stock = stockRepository.findById(id).orElseThrow();
            stock.decrease(quantity);
            stockRepository.save(stock);

        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } finally {
            // 4. 반드시 락을 해제
            if (lock.isHeldByCurrentThread()) {
                lock.unlock();
            }
        }
    }
}
```

## 4. 주의사항: 트랜잭션과 락의 순서

가장 많이 하는 실수 중 하나가 **`@Transactional`과 락의 순서**입니다.

- 잘못된 예: `@Transactional` 내부에서 락을 거는 경우
- 이유: 트랜잭션이 커밋되기 전에 락이 먼저 풀려버리면, 다른 스레드가 커밋 전 데이터를 읽어가는 **Race Condition**이 발생합니다.

해결책: 락을 획득하는 별도의 AOP나 상위 메서드를 만들어서, **락 획득 -> 트랜잭션 시작 -> 비즈니스 로직 -> 트랜잭션 종료 -> 락 해제** 순서가 되도록 설계해야 합니다.

처리 시간이 `leaseTime`보다 길어지면 작업 중에 락이 풀립니다. 위 예제의 1초는 짧은 재고 차감을 가정한 값입니다. 시간을 예측하기 어렵다면 `leaseTime`을 빼고 호출하는 방법이 있습니다. 그러면 Redisson의 watchdog이 작업이 끝날 때까지 락을 연장합니다.

## 5. 마무리

Redisson을 이용하면 복잡한 분산 환경에서도 단일 서버에서 `synchronized`를 쓰는 것처럼 편하게 동시성을 제어할 수 있습니다.

단순히 "동작한다"는 것에 만족하지 않고, 네트워크 부하(Pub/Sub)와 **트랜잭션 커밋 시점**까지 고민하는 개발자가 된다면 더 견고한 시스템을 만들 수 있을 것입니다.
