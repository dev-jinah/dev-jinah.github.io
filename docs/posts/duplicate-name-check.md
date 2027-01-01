---
title: "이름 중복 확인은 조회만으로 충분할까"
description: "저장하기 전에 같은 이름이 있는지 조회했는데도 중복이 생긴다. 조회와 저장 사이의 틈을 데이터베이스가 막게 하는 방법."
category: java-spring
date: 2018-01-01
updated: 2027-01-01
period: half
---

이름이 겹치면 안 되는 데이터를 저장한다. 먼저 조회해 보고 없으면 저장한다.

```java
if (policyMapper.countByName(name) > 0) {
    throw new DuplicateNameException(name);
}
policyMapper.insert(name);
```

혼자 쓰면 잘 된다. 그런데 어느 날 같은 이름이 두 개 생긴다. 두 사람이 거의 동시에 저장했거나 저장 버튼이 두 번 눌린 경우다. 둘 다 조회할 때는 아직 없었으므로 둘 다 저장한다.

서버가 한 대일 때 `synchronized`를 붙이면 막히는 것처럼 보인다. 두 대가 되는 날 다시 생긴다.

## 마지막 확인은 데이터베이스가 한다

```sql
ALTER TABLE policy
ADD CONSTRAINT uk_policy_name UNIQUE (name);
```

조건을 테이블에 걸어 두면 어떤 경로로 저장하든 한쪽은 실패한다. 배치에서 넣어도, 누가 직접 SQL을 실행해도 마찬가지다.

이미 중복이 있으면 이 명령이 실패한다. 먼저 같은 이름을 찾아 정리해야 한다.

## 실패를 알아볼 수 있는 오류로 바꾼다

```java
public void create(String rawName) {
    String name = rawName.strip();

    try {
        policyMapper.insert(name);
    } catch (DuplicateKeyException e) {
        throw new DuplicateNameException(name);
    }
}
```

Spring과 MyBatis를 쓰면 중복 오류가 `DuplicateKeyException`으로 온다. 사용자에게 "이미 있는 이름입니다"라고 보여 줄 수 있게 바꾼다. 그대로 두면 500 오류가 된다.

JPA에서는 `save`를 부른 순간 SQL이 실행되지 않을 수 있다. 여기서 잡으려면 `saveAndFlush`를 쓴다. 잡히는 예외도 `DataIntegrityViolationException`이라서 null이나 외래 키 문제가 섞일 수 있으니 어느 제약에 걸렸는지 확인한다.

## 그래도 조회는 남긴다

입력하는 동안 알려 주는 것은 여전히 도움이 된다. 저장을 누르기 전에 알면 다시 입력할 일이 줄어든다. 미리 조회하는 것은 안내이고, 막는 일은 제약 조건이 맡는다.

수정 화면에서는 자기 자신을 빼고 찾는다.

```sql
SELECT COUNT(*)
FROM policy
WHERE name = #{name}
  AND id <> #{id}
```

이 조건을 빠뜨리면 설명만 고치고 저장해도 이름이 중복이라고 나온다.

## 같은 이름의 기준

- 앞뒤 공백은 저장하기 전에 지운다.
- `Holiday`와 `holiday`를 같게 볼지 정한다. MariaDB에서 흔히 쓰는 `_ci` 정렬은 둘을 같게 본다. 뒤쪽 공백도 무시하는 경우가 많다.
- 지운 데이터의 이름을 다시 쓸 수 있는지 정한다. 삭제 표시만 하는 테이블이라면 지운 이름이 계속 자리를 차지한다.

화면과 서버, 데이터베이스가 다른 기준을 쓰면 화면에서는 괜찮다고 했는데 저장이 실패하는 일이 생긴다.

값을 SQL 문자열에 직접 이어 붙여 조회하지 않는 것도 중요하다. 이름에 작은따옴표 하나만 들어가도 오류가 나고, SQL Injection으로 이어진다.
