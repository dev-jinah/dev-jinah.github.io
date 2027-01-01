---
title: "메시지 이름 깨짐(인코딩) 이슈 분석과 확인 방법"
description: "암호화된 발송 데이터에서 깨진 이름만 골라 영향 범위를 좁혀 간 과정."
category: batch-messaging
date: 2026-03-27
koOnly: true
origin: ["https://velog.io/@jahappy/%EB%A9%94%EC%8B%9C%EC%A7%80-%EC%9D%B4%EB%A6%84-%EA%B9%A8%EC%A7%90%EC%9D%B8%EC%BD%94%EB%94%A9-%EC%9D%B4%EC%8A%88-%EB%B6%84%EC%84%9D-%EB%B0%8F-%ED%99%95%EC%9D%B8-%EB%B0%A9%EB%B2%95"]
---

최근 메시지 발송 데이터 중 일부에서 사용자 이름이 정상적으로 출력되지 않고 깨지는 현상이 확인되었습니다.

단순 표시 문제가 아니라 실제 데이터 값 자체가 비정상 문자로 저장된 케이스였습니다.

이번 글에서는 해당 이슈를 어떻게 확인했고 어떤 방식으로 분석했는지 공유해보려고 합니다.

## 문제 확인

초기에는 화면(UI) 문제를 의심했지만 로그 데이터를 직접 확인한 결과 일부 값이 **이미 깨진 상태로 저장**되어 있었습니다. 특히 발송 데이터는 암호화된 상태로 저장되어 있기 때문에 확인을 위해서는 다음 과정이 필요했습니다.

- 데이터 복호화
- JSON 구조 파싱
- 특정 필드(이름) 추출

## 데이터 조회 방식

암호화된 메시지 데이터를 복호화한 뒤 메시지 변수에 포함된 `이름` 값을 추출했습니다.

```sql
SELECT 
    JSON_UNQUOTE(
        JSON_EXTRACT(
            FN_DECRYPT(암호화컬럼),
            '$.message_variable.이름'
        )
    ) AS name
FROM 발송로그
WHERE 상태코드 = '정상'
AND 발송시간 >= '2026-03-26 17:15:00';
```

## 깨진 데이터 선별

정상적인 이름은 일반적으로 한글, 영문, 숫자, 일부 특수문자로 구성됩니다.  
이 기준을 바탕으로 **비정상 문자를 포함한 데이터만 필터링**했습니다.

```sql
SELECT *
FROM (
    SELECT 
        JSON_UNQUOTE(JSON_EXTRACT(FN_DECRYPT(암호화컬럼), '$.message_variable.이름')) AS name,
        발송시간
    FROM 발송로그
    WHERE 상태코드 = '정상'
    AND 발송시간 >= '2026-03-26 17:15:00'
) t
WHERE 
    name IS NOT NULL
    AND TRIM(name) <> ''
    AND name REGEXP '[^가-힣a-zA-Z0-9\\s()&·~\\-]';
```

이 과정을 통해 정상 데이터는 제외하고 깨짐이 의심되는 데이터만 추려낼 수 있었습니다.

## 영향 범위 확인

문제가 특정 대상에 집중되어 있는지 확인하기 위해  
계정(광고주) 단위로 집계를 진행했습니다.

```sql
SELECT 
    advertiser_id,
    COUNT(*) AS 발생건수
FROM (
    SELECT 
        advertiser_id,
        JSON_UNQUOTE(JSON_EXTRACT(FN_DECRYPT(암호화컬럼), '$.message_variable.이름')) AS name
    FROM 발송로그
    WHERE 상태코드 = '정상'
    AND 발송시간 >= '2026-03-26 17:15:00'
) t
WHERE 
    name IS NOT NULL
    AND TRIM(name) <> ''
    AND name REGEXP '[^가-힣a-zA-Z0-9\\s()&·~\\-]'
GROUP BY advertiser_id
ORDER BY 발생건수 DESC;
```

## 분석 포인트

- 특정 시점 이후 데이터에서 집중 발생
- 전체가 아닌 일부 케이스에서만 발생
- 정상 데이터와 혼재되어 있음

이를 통해 **데이터 생성 또는 처리 과정 중 특정 구간에서 문제가 발생했을 가능성**을 확인할 수 있었습니다.

문자 깨짐 이슈는 단순히 화면상의 문제가 아니라 데이터 처리 흐름 전반과 연결될 수 있는 이슈입니다.

이번 사례처럼

- 복호화 → 데이터 추출 → 조건 필터링 → 집계

과정을 통해 단계적으로 확인하면 문제 범위와 패턴을 빠르게 파악할 수 있습니다.
