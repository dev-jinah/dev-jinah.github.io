---
title: "Is checking for a duplicate name before saving enough?"
description: "You looked for the name before saving and still ended up with two. How to let the database close the gap between the check and the insert."
category: java-spring
date: 2018-01-01
updated: 2027-01-01
period: half
---

You are saving something whose name must be unique. You look it up first, and save if it is not there.

```java
if (policyMapper.countByName(name) > 0) {
    throw new DuplicateNameException(name);
}
policyMapper.insert(name);
```

It works as long as you are alone. Then one day there are two rows with the same name. Two people saved at almost the same moment, or someone pressed the button twice. Neither check found anything, so both were saved.

With one server, `synchronized` seems to fix it. The problem returns on the day you add a second server.

## Let the database have the last word

```sql
ALTER TABLE policy
ADD CONSTRAINT uk_policy_name UNIQUE (name);
```

With the rule on the table, one of the two will fail however the data arrives, whether from a batch job or from someone running SQL by hand.

The command itself fails if duplicates already exist, so find and clean those up first.

## Turn the failure into a message people understand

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

With Spring and MyBatis, the duplicate error arrives as `DuplicateKeyException`. Convert it so that the user sees "That name is already taken." Otherwise they see a 500 error.

With JPA, `save` may not run the SQL right away. Use `saveAndFlush` if you want to catch the error here. The exception you get is `DataIntegrityViolationException`, which also covers null and foreign key problems, so check which constraint failed.

## Keep the lookup anyway

Telling people while they type is still useful. Hearing about it before pressing Save means less retyping. The lookup is there to help, and the constraint is there to prevent.

On an edit screen, leave the row itself out of the search.

```sql
SELECT COUNT(*)
FROM policy
WHERE name = #{name}
  AND id <> #{id}
```

Forget that condition, and changing only the description will tell you the name is taken.

## What counts as the same name?

- Trim spaces at both ends before saving.
- Decide whether `Holiday` and `holiday` are the same. The `_ci` collations common in MariaDB say they are, and many of them ignore trailing spaces as well.
- Decide whether a deleted name can be used again. If rows are only marked as deleted, the old name still takes up its place.

If the screen, the server and the database use different rules, the screen says the name is fine and the save fails.

One more thing: never build this lookup by joining the name into the SQL text. A single quote in a name breaks it, and that is also how SQL injection starts.
