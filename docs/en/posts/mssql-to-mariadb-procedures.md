---
title: "What changes when you move SQL Server procedures to MariaDB"
description: "Syntax errors are easy to find. The harder differences give a different answer with no error at all. A checklist for the move."
category: database
date: 2019-07-01
updated: 2027-01-01
period: half
---

Sometimes the same feature has to run on both SQL Server and MariaDB. When you port a procedure, the first thing you notice is that the function names are different. That part is easy, because the error messages lead you through it.

## Things you only rename

```sql
CREATE PROCEDURE dbo.find_policy
    @id int
AS
BEGIN
    SET NOCOUNT ON;

    SELECT TOP 1 id,
           name + ' (' + ISNULL(memo, '-') + ')' AS label,
           GETDATE() AS read_at
    FROM policy
    WHERE id = @id;
END
```

```sql
DELIMITER //
CREATE PROCEDURE find_policy(IN p_id INT)
BEGIN
    SELECT id,
           CONCAT(name, ' (', IFNULL(memo, '-'), ')') AS label,
           NOW() AS read_at
    FROM policy
    WHERE id = p_id
    LIMIT 1;
END //
DELIMITER ;
```

| SQL Server | MariaDB |
|---|---|
| `TOP 1` | `LIMIT 1` |
| `GETDATE()` | `NOW()` |
| `ISNULL(a, b)` | `IFNULL(a, b)` |
| `SCOPE_IDENTITY()` | `LAST_INSERT_ID()` |
| `#temp` | `CREATE TEMPORARY TABLE` |
| `[name]` | `` `name` `` |

MariaDB has an `ISNULL` too, but it is a different function. It takes one value and tells you whether it is null.

## Things that change the result without an error

**Joining strings.** In MariaDB, `+` is arithmetic. `'a' + 'b'` gives `0` and no error. If you see a zero where a name should be, look here.

**`CONCAT` and null.** SQL Server's `CONCAT` treats null as an empty string. In MariaDB, one null makes the whole result null. Wrap anything that can be empty in `IFNULL`.

**Dividing integers.** `5 / 2` is `2` in SQL Server and `2.5` in MariaDB. Ratios and page counts are where this shows up. Use `5 DIV 2` in MariaDB if you want the whole number.

**Upper and lower case.** On both sides this depends on the collation. Two values that count as duplicates in one database may be different in the other.

## When a parameter has the same name as a column

SQL Server parameters carry a mark, as in `@id`, so they cannot be mistaken for columns. MariaDB has no such mark.

```sql
CREATE PROCEDURE count_policy(IN id INT)
BEGIN
    SELECT COUNT(*) FROM policy WHERE id = id;
END
```

This is what you get by simply removing the `@`. Both sides of `id = id` refer to the parameter, so the condition is always true. I ran it on a table with three rows, asked for one, and got `3`. In a `SELECT` that is a strange number. In a `DELETE` it would be every row in the table.

One naming rule prevents it: start every parameter with `p_`.

## Handling errors

`TRY...CATCH` in SQL Server becomes a handler in MariaDB.

```sql
CREATE PROCEDURE rename_policy(IN p_id INT, IN p_name VARCHAR(50))
BEGIN
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    START TRANSACTION;
    UPDATE policy SET name = p_name WHERE id = p_id;
    INSERT INTO policy_history (policy_id, name) VALUES (p_id, p_name);
    COMMIT;
END
```

Without `RESIGNAL`, the procedure rolls back and then looks as if it succeeded. Always pass the error on so that the caller knows.

## Keeping the two in step

Moving the code once is the easy part. Keeping two copies the same afterwards is harder.

- Load the same data into both databases, call both with the same values, and compare the results.
- Include nulls, empty strings, empty results and non-English text in that data.
- When you change one, change the other in the same commit.

For a new feature, consider doing the calculation in application code. The simpler the SQL, the fewer differences there are to worry about.
