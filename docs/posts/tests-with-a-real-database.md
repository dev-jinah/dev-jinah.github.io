---
title: "테스트는 모두 통과했는데 왜 장애가 났을까"
description: "처음 저장하는 경우만 시험하면 두 번째 저장에서 무너진다. 적은 수의 테스트로 배포를 믿을 수 있게 만드는 기준."
category: java-spring
date: 2022-12-04
updated: 2027-01-01
---

테스트가 모두 통과했고 손으로도 확인했다. 그런데 배포하자마자 오류가 난다. 이런 경우를 들여다보면 테스트가 없었던 것보다 엉뚱한 곳을 시험한 경우가 많다.

가장 흔한 예가 이미 있는 데이터다. 새로 저장하는 기능을 시험할 때는 늘 빈 데이터베이스에서 시작한다. 실제로는 이미 저장한 것을 다시 보내는 사용자가 있다. 같은 쿠폰을 두 번 등록하면 처음 것을 돌려줘야 하는데, 아무도 그 경우를 시험하지 않았다.

## 가짜로는 보이지 않는 것

데이터베이스를 가짜로 바꾼 테스트는 빠르다. 대신 내가 생각한 대로만 답한다. 다음은 진짜 데이터베이스에서만 드러난다.

- `UNIQUE` 제약에 걸렸을 때 어떤 예외가 나는가
- 트랜잭션이 끝날 때 나가는 SQL이 맞는가
- 대소문자와 공백을 같게 보는가
- 쿼리의 문법이 이 데이터베이스에서 맞는가

H2 같은 메모리 데이터베이스도 진짜와는 다르다. MariaDB에서만 쓰는 문법이 있거나, H2에서는 되고 MariaDB에서는 안 되는 일이 생긴다.

## 진짜 데이터베이스로 시험한다

```java
@SpringBootTest
@Testcontainers
class CouponServiceTest {

    @Container
    @ServiceConnection
    static MariaDBContainer<?> db = new MariaDBContainer<>("mariadb:11.8");

    @Autowired CouponService couponService;
    @Autowired CouponRepository couponRepository;

    @AfterEach
    void clean() {
        couponRepository.deleteAllInBatch();
    }

    @Test
    void registering_the_same_coupon_twice_returns_the_first_one() {
        Coupon first = couponService.register("WELCOME", 1L);
        Coupon second = couponService.register("WELCOME", 1L);

        assertThat(second.getId()).isEqualTo(first.getId());
        assertThat(couponRepository.count()).isEqualTo(1);
    }
}
```

Testcontainers는 테스트하는 동안만 MariaDB를 띄운다. 운영과 같은 버전을 쓴다.

테스트에 `@Transactional`을 붙이면 끝나고 되돌려 줘서 편하다. 하지만 실제 커밋이 일어나지 않아서 커밋할 때 나는 오류를 놓친다. 저장이 중요한 테스트라면 붙이지 않고 직접 지운다.

## 두 번째와 동시에

같은 요청이 한꺼번에 올 때도 시험한다.

```java
@Test
void only_one_coupon_is_created_when_requests_arrive_together() throws Exception {
    int requests = 20;
    CountDownLatch start = new CountDownLatch(1);

    try (var executor = Executors.newFixedThreadPool(requests)) {
        List<Future<Coupon>> results = new ArrayList<>();
        for (int i = 0; i < requests; i++) {
            results.add(executor.submit(() -> {
                start.await();
                return couponService.register("WELCOME", 1L);
            }));
        }
        start.countDown();
        for (Future<Coupon> result : results) result.get(10, SECONDS);
    }

    assertThat(couponRepository.count()).isEqualTo(1);
}
```

먼저 조회하고 없으면 저장하는 코드라면 이 테스트에서 걸릴 가능성이 높다. 늘 걸리지는 않는다. 시간에 따라 달라지는 문제는 통과했다고 안전하다는 증거가 되지 않는다. 마지막은 `UNIQUE` 제약이 지킨다.

## 무엇을 얼마나 시험할까

| 종류 | 시험하는 것 | 양 |
|---|---|---|
| 단위 테스트 | 계산과 규칙 | 많이 |
| 통합 테스트 | 저장, 조회, 외부 연결의 경계 | 중요한 흐름마다 |
| 전체 흐름 | 로그인부터 주문까지 | 몇 개만 |

통합 테스트를 쓸 때는 기능마다 네 가지를 묻는다.

1. 처음이면 어떻게 되는가?
2. 이미 있으면 어떻게 되는가?
3. 동시에 오면 어떻게 되는가?
4. 중간에 실패하면 무엇이 남는가?

기능 하나에 이 네 개만 있어도 줄의 수를 채우는 테스트 수십 개보다 낫다. 코드의 몇 퍼센트를 지나갔는지는 무엇을 확인했는지 말해 주지 않는다.

## 믿을 수 있게 유지하기

- 가끔 실패하는 테스트는 바로 고치거나 뺀다. 그대로 두면 진짜 실패도 다시 돌려 보고 넘어가게 된다.
- 깨진 채로 오래 둔 테스트는 없는 것보다 나쁘다. 합치기 전에 모두 통과해야 하는 규칙을 둔다.
- 장애가 나면 고치기 전에 그 장애를 다시 일으키는 테스트부터 쓴다. 같은 문제가 다시 들어오면 배포하기 전에 걸린다.

테스트의 목적은 배포해도 되는지에 답하는 것이다. 통과했는데도 배포가 불안하다면 무엇이 불안한지를 적어 본다. 그것이 다음에 쓸 테스트다.
