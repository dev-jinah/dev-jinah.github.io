---
title: "12월에만 틀리는 날짜 코드"
description: "이번 주와 이번 달을 계산하는 코드에는 몇 달 뒤에 드러나는 버그가 숨는다. 예전 C++ 코드의 실수를 찾고 Java로 다시 썼다."
category: java-spring
date: 2018-01-01
updated: 2027-01-01
period: half
---

검색 화면에는 오늘, 이번 주, 이번 달 버튼이 자주 붙는다. MFC를 쓰던 2018년의 필기에도 이 기능이 있었다. 지금 다시 읽어 보니 버그가 하나 보인다.

```cpp
// 이번 달의 마지막 날 구하기
CTime now = CTime::GetCurrentTime();
CTime nextMonth(now.GetYear(), now.GetMonth() + 1, 1, 0, 0, 0);
CTime lastDay = nextMonth - CTimeSpan(1, 0, 0, 0);
```

다음 달 1일에서 하루를 빼면 이번 달의 마지막 날이 나온다. 31일인지 30일인지, 2월이 며칠인지 몰라도 되는 좋은 생각이다.

문제는 12월이다. `GetMonth() + 1`이 13이 된다. 13월은 없으므로 디버그 빌드에서는 경고 창이 뜨며 멈추고, 릴리스 빌드에서는 그 검사 없이 잘못된 값으로 이어진다. 2월에 만들고 시험했다면 열 달 동안 아무도 모른다.

## 달을 더하는 일은 라이브러리에 맡긴다

```java
LocalDate first = today.withDayOfMonth(1);
LocalDate next = first.plusMonths(1);
```

`plusMonths`는 12월 다음을 이듬해 1월로 넘긴다. 숫자에 직접 1을 더하는 코드가 보이면 의심한다. `LocalDate.of(2018, 13, 1)`은 Java에서도 예외가 난다.

1월 31일에 한 달을 더하면 2월 28일이 된다. Java가 그렇게 정해 둔 동작이다. 결제일처럼 31일을 기억해야 한다면 원래 날짜를 따로 저장하고 거기서 계산한다.

## 마지막 날 대신 다음 날을 쓴다

기간을 검색할 때는 마지막 날을 구할 필요가 없다.

```sql
SELECT *
FROM orders
WHERE created_at >= :from
  AND created_at <  :to
```

시작은 이번 달 1일, 끝은 다음 달 1일로 두고 끝은 포함하지 않는다. 마지막 날을 `2018-12-31 00:00:00`으로 넣어서 31일의 주문이 통째로 빠지는 실수도 함께 막는다. `23:59:59`를 붙이는 방법은 그 뒤 1초 안에 저장된 데이터를 놓칠 수 있다.

## 이번 주는 언제 시작할까

일요일을 1로 세는 달력에서 월요일부터 시작하는 주를 구하면 일요일만 따로 처리해야 한다. 필기 속 코드에도 일요일이면 6일을 빼는 분기가 있었다.

```java
LocalDate monday = today.with(
        TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
LocalDate nextMonday = monday.plusWeeks(1);
```

`previousOrSame`을 쓰면 분기가 없어진다. 일요일인 3월 4일을 넣으면 앞선 월요일인 2월 26일이 나온다. 한 주의 시작이 월요일인지 일요일인지는 나라와 업무에 따라 다르므로 코드보다 먼저 정한다.

## 오늘을 바깥에서 받는다

계산하는 코드 안에서 현재 시간을 부르면 12월이 올 때까지 시험할 수 없다. 오늘을 매개변수로 받으면 원하는 날짜를 모두 넣어 볼 수 있다.

```java
@ParameterizedTest
@CsvSource({
    "2018-12-15, 2018-12-01, 2019-01-01",
    "2018-02-28, 2018-02-01, 2018-03-01",
    "2020-02-29, 2020-02-01, 2020-03-01",
    "2018-01-31, 2018-01-01, 2018-02-01"
})
void monthRange(LocalDate today, LocalDate from, LocalDate to) {
    Period period = Period.monthOf(today);

    assertThat(period.from()).isEqualTo(from);
    assertThat(period.to()).isEqualTo(to);
}
```

날짜 코드를 시험할 때 쓰는 값은 거의 정해져 있다. 12월, 1월 31일, 평년과 윤년의 2월 말, 일요일이다. 이 다섯 줄이면 몇 달 뒤에 만날 오류를 오늘 볼 수 있다.

서버의 시간대도 함께 정해 둔다. 한국에서 오전 9시 전이면 UTC로는 아직 어제다.
