---
title: "Changing one column takes several deployments"
description: "While servers are replaced one by one, old and new code run together. Expand, migrate, contract, and write a plan others can follow."
category: infra
date: 2023-07-01
updated: 2027-01-01
period: half
---

You want to rename the `nickname` column to `display_name`. Renaming it in the database and deploying new code sounds enough. But for a few minutes in between, errors pour in. Servers still running the old code are looking for a column that is gone.

## Old and new code live side by side

When you replace servers one at a time, both versions use the same database for a while. If you roll back, the old code has to work with the new database. So the database must always be in a state that **both versions can use**.

## Expand, migrate, contract

**1. Expand.** Add the new column and allow it to be empty.

```sql
ALTER TABLE member ADD COLUMN display_name VARCHAR(100) NULL;
```

**2. Write to both.** The new code saves to both columns and still reads from the old one.

**3. Migrate.** Fill in existing data. I describe how in [Updating a million rows](./update-a-million-rows). Check that the two columns match.

**4. Switch reads.** Read from the new column. Keep writing to both.

**5. Contract.** After a few days, remove the code that writes to the old column. When that deployment is stable, drop the column.

```sql
ALTER TABLE member MODIFY COLUMN display_name VARCHAR(100) NOT NULL;
ALTER TABLE member DROP COLUMN nickname;
```

Several deployments may look like a lot of trouble. In return, you can stop at any step with the service running, and go back one step at any time.

## Check for locks

Adding a column is usually quick, but depending on the version and the change, the whole table may be rebuilt. For a large table, time it on similar data first. If a long query is running, even a simple change waits for it, and every request after that waits too.

## A plan someone else can follow

A deployment plan is not a note to yourself. If you are away, another person should be able to copy and paste their way through it.

| Item | What to write |
| --- | --- |
| Steps | The exact commands |
| Expected time | What you measured in rehearsal |
| Check | What success looks like |
| When to stop | A number for errors or response time |
| Rollback | For each step |
| People | Who checks it, and who is affected |

"Check that it works" means something different to everyone. Write "change one member's name, load it again and see that it matches".

Writing the rollback shows you which steps cannot be undone. Dropping a column is one. Leave those for another day, and check the backup first.

## Rehearse it properly

In the test environment, follow the plan from the top. If you have to fix something by hand, fix the plan too. One typo found here saves half an hour on the real day.
