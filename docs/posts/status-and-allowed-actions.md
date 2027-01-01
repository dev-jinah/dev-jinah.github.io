---
title: "예약, 진행, 중지: 상태마다 누를 수 있는 버튼 정하기"
description: "버튼을 숨기는 조건이 화면과 서버에 흩어지면 반드시 어긋난다. 표 하나로 정리하고 서버가 알려 주게 만들기."
category: java-spring
date: 2021-01-01
updated: 2027-01-01
period: half
---

예약하고 시작하고 멈추는 기능이 있다. 진행 중에는 지울 수 없어야 하고, 끝난 것은 고칠 수 없어야 한다. 처음에는 화면의 버튼마다 `if`를 쓴다. 버튼이 늘어나면 어떤 상태에서 무엇이 되는지 아무도 한 번에 말하지 못한다.

## 코드보다 표를 먼저 쓴다

| | 예약 | 진행 | 중지 | 종료 |
|---|---|---|---|---|
| 시작 | 가능 | | 가능 | |
| 중지 | | 가능 | | |
| 종료 | | | 가능 | |
| 변경 | 가능 | | | |
| 삭제 | 가능 | | | |

설문 조사를 예로 든 표다. 빈칸이 중요하다. "진행 중에 바로 종료할 수 있나요?"처럼 정하지 않은 것이 빈칸에서 드러난다. 기획하는 사람과 이 표를 놓고 이야기하면 개발한 뒤에 나올 질문을 먼저 들을 수 있다.

## 표를 그대로 코드로 옮긴다

```java
public enum SurveyStatus { SCHEDULED, RUNNING, PAUSED, FINISHED }

public enum SurveyAction {
    START(EnumSet.of(SCHEDULED, PAUSED)),
    PAUSE(EnumSet.of(RUNNING)),
    FINISH(EnumSet.of(PAUSED)),
    EDIT(EnumSet.of(SCHEDULED)),
    DELETE(EnumSet.of(SCHEDULED));

    private final Set<SurveyStatus> allowedFrom;

    SurveyAction(Set<SurveyStatus> allowedFrom) {
        this.allowedFrom = allowedFrom;
    }

    public boolean allowedIn(SurveyStatus status) {
        return allowedFrom.contains(status);
    }
}
```

규칙이 한곳에 모인다. 표와 코드를 나란히 놓고 줄마다 비교할 수 있다. 상태가 하나 늘면 여기만 고치면 된다.

## 화면은 묻기만 한다

서버가 지금 할 수 있는 일을 함께 내려 준다.

```json
{
  "id": 17,
  "status": "PAUSED",
  "actions": ["START", "FINISH"]
}
```

```vue
<button
  v-for="action in survey.actions"
  :key="action"
  @click="run(action)"
>
  {{ labels[action] }}
</button>
```

화면에 상태 비교가 없으니 규칙이 바뀌어도 화면은 그대로다. 권한도 서버에서 함께 걸러서 보내면 된다.

버튼을 아예 숨길지, 보이지만 누를 수 없게 할지도 정한다. 기다리면 누를 수 있게 되는 버튼이라면 보여 주고 이유를 알려 주는 편이 친절하다.

## 서버에서 다시 확인한다

버튼이 보이지 않아도 요청은 보낼 수 있다. 화면을 열어 둔 사이에 다른 사람이 상태를 바꿨을 수도 있다.

```sql
UPDATE survey
SET status = 'RUNNING'
WHERE id = #{id}
  AND status IN ('SCHEDULED', 'PAUSED')
```

상태를 조회해서 확인하고 따로 수정하면 그 사이에 바뀔 수 있다. 수정하는 SQL에 조건을 함께 넣으면 한 번에 끝난다. 바뀐 행이 0건이면 이미 상태가 달라진 것이다. 이때는 `409`로 답하고 화면이 최신 상태를 다시 읽게 한다.

## 시간이 지나면 바뀌는 상태

예약한 시간이 되어 진행으로 넘어가는 것은 누가 바꿀까? 배치로 바꾸면 실행 간격만큼 늦는다. 조회할 때 시간을 비교해서 계산하면 저장된 값과 보이는 값이 달라질 수 있다.

어느 쪽이든 괜찮지만 한 가지로 정해야 한다. 배치를 쓴다면 예약 시간이 지났는데 아직 예약 상태인 짧은 순간에 변경을 허용할지도 표에 적어 둔다.

## 확인할 것

- 표의 모든 칸을 테스트로 만든다. 상태 네 개, 동작 다섯 개면 스무 가지뿐이다.
- 같은 버튼을 두 번 빠르게 눌러 본다.
- 두 창에서 열고 한쪽에서 바꾼 다음 다른 쪽에서 눌러 본다.
