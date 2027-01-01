---
title: "Scheduled, running, paused: deciding which buttons to allow"
description: "When the rules for showing buttons are scattered between the screen and the server, they drift apart. Put them in one table and let the server answer."
category: java-spring
date: 2021-01-01
updated: 2027-01-01
period: half
---

Something can be scheduled, started and paused. It must not be deleted while it runs, or edited once it has finished. At first you write an `if` on each button. As buttons are added, nobody can say at a glance what is possible in which state.

## Write the table before the code

| | Scheduled | Running | Paused | Finished |
|---|---|---|---|---|
| Start | yes | | yes | |
| Pause | | yes | | |
| Finish | | | yes | |
| Edit | yes | | | |
| Delete | yes | | | |

This example is for a survey. The empty cells matter most, because that is where undecided questions show up, such as "Can I finish it straight from running?" Go through the table with whoever plans the feature, and you hear those questions before you build it.

## Turn the table into code as it is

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

All the rules are in one place. You can put the table and the code side by side and compare them line by line. If a new state appears, this is the only thing to change.

## The screen only asks

The server sends the actions that are possible right now.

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

The screen never compares states, so it does not change when the rules do. The server can filter by permission at the same time.

Decide also whether to hide a button or show it disabled. If waiting would make it available, it is kinder to show it and say why it is off.

## Check again on the server

A request can be sent without a visible button. Someone else may also have changed the state while the page was open.

```sql
UPDATE survey
SET status = 'RUNNING'
WHERE id = #{id}
  AND status IN ('SCHEDULED', 'PAUSED')
```

If you read the state, check it and then update, it can change in between. Put the condition in the update itself and it happens in one step. If no rows changed, the state has already moved on. Answer with `409` and let the screen load the latest state.

## States that change with time

Who moves something from scheduled to running when the time comes? A batch job is late by up to its interval. Comparing times when you read means that the stored value and the displayed value can differ.

Either is fine, but choose one. If you use a batch job, write in the table whether editing is allowed in the short gap when the time has passed and the state still says scheduled.

## What to check

- Turn every cell into a test. Four states and five actions make only twenty cases.
- Press the same button twice, quickly.
- Open two windows, change the state in one, and press a button in the other.
