---
title: "Every test passed. Why did it still break?"
description: "Test only the first save, and the second one breaks production. How a small number of tests can make you trust a deploy."
category: java-spring
date: 2022-12-04
updated: 2027-01-01
---

All the tests passed and you checked it by hand. Then you deploy and it fails at once. Look closer, and often the problem is not that there were no tests but that they tested the wrong thing.

The most common case is data that already exists. When you test saving something new, you always start with an empty database. Real users send things they have already saved. Registering the same coupon twice should return the first one, and nobody tested that.

## What a fake cannot show you

Tests with a fake database are fast, but the fake answers only as you imagined. These things appear only with a real one:

- Which exception you get when a `UNIQUE` constraint fails
- Whether the SQL sent at the end of a transaction is right
- Whether upper and lower case, or trailing spaces, count as the same
- Whether the query is valid in this particular database

An in-memory database such as H2 is not the same either. Some syntax exists only in MariaDB, and some things work in H2 and fail in MariaDB.

## Test with the real one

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

Testcontainers runs MariaDB only while the tests run. Use the same version as production.

Adding `@Transactional` to a test is convenient, because everything is rolled back at the end. But nothing is ever committed, so you miss errors that happen on commit. When saving is what matters, leave it out and clean up yourself.

## The second time, and the same time

Also test the same request arriving many times at once.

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

Code that looks first and saves if nothing is there will probably fail this test, but not always. With timing problems, passing is not proof of safety. The `UNIQUE` constraint is what protects you in the end.

## What to test, and how much

| Kind | What it checks | How many |
|---|---|---|
| Unit tests | Calculations and rules | Many |
| Integration tests | The edges: saving, reading, outside systems | For each important path |
| Whole journeys | From login to order | Only a few |

For integration tests, ask four questions about each feature.

1. What happens the first time?
2. What happens if it already exists?
3. What happens if requests arrive together?
4. If it fails halfway, what is left behind?

These four are worth more than dozens of tests written to raise a percentage. How much code was run does not tell you what was checked.

## Keep them trustworthy

- Fix or remove a test that fails now and then. If it stays, people will rerun real failures and move on.
- Tests left broken for a long time are worse than none. Require all of them to pass before merging.
- After an outage, write a test that reproduces it before you fix it. If the same problem comes back, you catch it before the deploy.

The purpose of tests is to answer whether you can deploy. If they pass and you still feel uneasy, write down what worries you. That is the next test.
