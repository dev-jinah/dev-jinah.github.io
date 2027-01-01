---
title: "The date code that only breaks in December"
description: "Code for \"this week\" and \"this month\" hides bugs that appear months later. I found one in my old C++ notes and rewrote it in Java."
category: java-spring
date: 2018-01-01
updated: 2027-01-01
period: half
---

Search screens often have buttons for today, this week and this month. My 2018 notes from working with MFC include that feature. Reading them again, I can see a bug.

```cpp
// Last day of this month
CTime now = CTime::GetCurrentTime();
CTime nextMonth(now.GetYear(), now.GetMonth() + 1, 1, 0, 0, 0);
CTime lastDay = nextMonth - CTimeSpan(1, 0, 0, 0);
```

Take the first of next month, subtract one day, and you have the last day of this month. It is a good idea, because you never need to know whether the month has 30 or 31 days, or how long February is.

The problem is December. `GetMonth() + 1` becomes 13, and there is no such month. A debug build stops with a warning box. A release build skips that check and carries on with a bad value. If you write and test this in February, nobody finds out for ten months.

## Let the library add the month

```java
LocalDate first = today.withDayOfMonth(1);
LocalDate next = first.plusMonths(1);
```

`plusMonths` turns December into January of the next year. Be suspicious of any code that adds 1 to a month number by hand. `LocalDate.of(2018, 13, 1)` throws an exception in Java too.

Adding one month to January 31 gives February 28. That is the defined behavior, not an error. If you need to remember the 31st, as with a billing date, store the original day and calculate from that.

## Use the next day, not the last day

To search a period, you do not need the last day at all.

```sql
SELECT *
FROM orders
WHERE created_at >= :from
  AND created_at <  :to
```

Start at the first of this month, end at the first of the next, and leave the end out. This also prevents another mistake: setting the end to `2018-12-31 00:00:00` and losing every order from the 31st. Adding `23:59:59` can still miss whatever was saved during the final second.

## When does the week start?

If your calendar counts Sunday as day 1 and your week starts on Monday, Sunday needs special treatment. The code in my notes had a branch that subtracts six days on Sundays.

```java
LocalDate monday = today.with(
        TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
LocalDate nextMonday = monday.plusWeeks(1);
```

`previousOrSame` removes the branch. Give it Sunday, March 4, and it returns the Monday before, February 26. Whether a week starts on Monday or Sunday depends on the country and the business, so settle that before writing code.

## Pass today in from outside

If the calculation asks for the current time itself, you cannot test December until December. Take today as a parameter and you can try any date you like.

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

The dates worth testing are nearly always the same: December, January 31, the end of February in normal and leap years, and a Sunday. Those few lines show you today the errors you would meet months from now.

Decide on the server's time zone as well. Before nine in the morning in Korea, it is still yesterday in UTC.
