---
title: "Updating a million rows without stopping the service"
description: "Why one big UPDATE is a bad idea, a script that commits in batches, and how to rehearse, check and undo it."
category: database
date: 2023-07-01
updated: 2027-01-01
period: half
---

You add a grade column to the member table, and a million existing members need a default. In SQL that is one line, and that line can stop your service.

## What goes wrong in one go

- Every row stays locked until the commit. Requests that change member data wait.
- If it fails halfway, undoing it also takes a long time.
- Replicas fall behind while they repeat the same work.

So split it into small pieces, commit each one and rest in between.

## The script

```python
import os
import time
import pymysql

BATCH = 1000
PAUSE = 0.2

conn = pymysql.connect(
    host=os.environ["DB_HOST"],
    user=os.environ["DB_USER"],
    password=os.environ["DB_PASSWORD"],
    database="shop",
    autocommit=False,
)

last_id = int(os.environ.get("START_ID", "0"))
total = 0

with conn.cursor() as cur:
    while True:
        cur.execute(
            "SELECT id FROM member WHERE id > %s AND grade_id IS NULL ORDER BY id LIMIT %s",
            (last_id, BATCH),
        )
        ids = [row[0] for row in cur.fetchall()]
        if not ids:
            break
        try:
            cur.execute("UPDATE member SET grade_id = 1 WHERE id IN %s AND grade_id IS NULL", (ids,))
            conn.commit()
        except Exception:
            conn.rollback()
            print(f"stopped after id={last_id}")
            raise
        total += cur.rowcount
        last_id = ids[-1]
        print(f"last_id={last_id} total={total}")
        time.sleep(PAUSE)
```

- **Move by primary key.** `OFFSET` gets slower as it goes, and it skips rows, because finished rows drop out of the condition.
- **Safe to run again.** It only touches rows where `grade_id IS NULL`, so you can stop and start over.
- **Pause between batches.** That leaves room for the service's own queries.
- **No credentials in the file.** Scripts like this tend to travel through notes and chat.

## New rows keep arriving

Members keep signing up while the script runs. Deploy the code that sets the grade first, then fill in the old rows. In the other order, empty rows keep appearing after the script has finished. I describe the full order in [Changing one column takes several deployments](./expand-and-contract).

## Before you run it in production

1. Try it on a similar amount of data and time it.
2. Work out the total. At 0.3 seconds per 1,000 rows, a million rows take five minutes.
3. Stop it halfway and run it again.
4. Save the old values. If you cannot undo it, do not start.
5. Decide when to stop, based on response time and replication lag.

## Afterwards

```sql
SELECT COUNT(*) FROM member WHERE grade_id IS NULL;
```

This should be 0. Do not rely on the number alone. Open a few records on screen. If the script changed a different number of rows from what you expected, find out why before moving on.
