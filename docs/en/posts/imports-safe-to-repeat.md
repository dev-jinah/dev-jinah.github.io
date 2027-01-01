---
title: "A data import you can safely run twice"
description: "If an import needs the warning \"Do not run again until it finishes,\" it will cause an accident one day. A structure that gives the same result however often it runs."
category: batch-messaging
date: 2017-01-01
updated: 2027-01-01
period: half
---

Every night you bring in employee data from another system. You delete yesterday's rows and insert the new ones. It is the easiest way to build it, and on a good day nothing goes wrong.

My 2017 notes list the steps for running such an import by hand, along with a warning that running it again before it finishes can lose data. When a warning is what protects your data, it is time to change the design.

## What can go wrong with delete and insert

- If inserting fails after the delete, the table is empty.
- If two runs overlap, one deletes what the other has just inserted.
- Anyone looking at the screen during the import sees no employees.
- If the sender provides an empty file by mistake, everything disappears, and the program reports success.

The last is the worst, because there is no error.

## Separate receiving from using

```sql
CREATE TABLE employee_import (
    run_id    BIGINT      NOT NULL,
    emp_no    VARCHAR(20) NOT NULL,
    name      VARCHAR(50) NOT NULL,
    dept_code VARCHAR(20) NOT NULL,
    PRIMARY KEY (run_id, emp_no)
);
```

Store what you receive in its own table first, with a number (`run_id`) for each run. If this fails, the real table is untouched. You also keep a record, so later you can answer the question "What did we receive that day?"

## Adjust, do not delete

```sql
INSERT INTO employee (emp_no, name, dept_code, active, last_run_id)
SELECT emp_no, name, dept_code, 1, run_id
FROM employee_import
WHERE run_id = :runId
ON DUPLICATE KEY UPDATE
    name        = VALUES(name),
    dept_code   = VALUES(dept_code),
    active      = 1,
    last_run_id = VALUES(last_run_id);

UPDATE employee
SET active = 0
WHERE last_run_id <> :runId
  AND active = 1;
```

Existing rows are updated and new ones are inserted. People who did not arrive this time are marked inactive and not deleted. Put both statements in one transaction.

Run it ten times with the same `run_id` and the result is the same. If it failed halfway, just run it again. Because rows are only marked inactive, a mistake is easy to undo.

If an older run is applied late, old data would overwrite new data. Reject any number lower than the last one applied.

## Stop when something looks wrong

```java
int before = employeeMapper.countActive();
int incoming = importMapper.countRows(runId);

if (incoming < before * 0.9) {
    throw new ImportRejectedException(
            "active=%d, incoming=%d".formatted(before, incoming));
}
```

If there were a thousand employees yesterday and three today, an error is more likely than a mass resignation. When the number drops too far, apply nothing and tell a person. Provide a way to confirm and continue as well, for the days when a big change is real.

Whether the limit is 10% or 30% depends on the data. Look at how much it changed per day over the past few months.

## Keep runs from overlapping

With this design, overlapping runs do not destroy data. They can still wait for each other or disagree about who is inactive, so allow only one at a time. Treat the lock as the last safeguard, and first build something that survives when the lock fails.

## Questions to ask when designing it

- If it stops halfway, what state is left behind?
- What happens if the same run is applied twice?
- What happens if the incoming data is empty?
- Can you go back to yesterday?
- Who notices on a day when it did not run?

For the last one, record successes too. With failure alerts alone, you miss the day it never started.
