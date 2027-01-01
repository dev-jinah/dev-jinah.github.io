---
title: "Null, empty and missing are not the same"
description: "If you do not decide how your API says \"no value\", each side will guess. Rules for reading, updating and errors."
category: java-spring
date: 2024-01-01
updated: 2027-01-01
period: half
---

When someone integrates with your API, they ask, "If there is no value, do I get an empty string, or is the field missing?" If the documentation does not say, they will guess.

```json
{ "nickname": "jin" }
{ "nickname": "" }
{ "nickname": null }
{ }
```

To a person, the last three all mean "no nickname". To a program, they are three different inputs.

## When reading

Choose one way and use it across the API. This is what I would recommend.

| Case | Response |
| --- | --- |
| No value yet | `null`, and always include the field |
| An empty list | `[]` |
| Not allowed to see it | Leave the field out, and document it |

If the field is always there, the other side can tell "no value" from "I misspelled the name". If you send `null` for a list, they have to check before every loop.

```java
public record MemberResponse(
        Long id,
        String name,
        @JsonInclude(JsonInclude.Include.ALWAYS) String nickname,
        List<String> tags) {

    public MemberResponse {
        tags = tags == null ? List.of() : List.copyOf(tags);
    }
}
```

Use an empty string only when a user can really enter one. If it also means "no value", you cannot tell them apart later.

## When updating

In a PATCH that changes part of a record, the difference matters even more.

- The field is missing: leave it alone.
- It is `null`: clear it.
- It has a value: change it.

Once it becomes a Java object, the first two are both `null`. Either the nickname disappears because it was not sent, or nobody can ever clear it. Use a type that knows the difference, such as `JsonNullable`, or read a `JsonNode` and check whether the field exists.

## Whose mistake is it?

When a required value is missing, choose the status code by asking who can fix it.

- If the caller left it out, return **400** and name the field.
- If the server is missing a setting it should have, return **500**. The caller cannot fix that, so log it and raise an alert.

Answer 400 for a server problem, and the other side will spend hours studying a request that was fine.

## Renaming a field

Changing `imageUrl` to `imageURL` is the same as removing it. One capital letter makes it a different field. Keep the published name, send the new one alongside it, and remove the old one when nobody uses it.

## Show examples

Two examples are better than a sentence of explanation. Put a response with every value filled in next to one where everything optional is empty. The second one is what reassures the person on the other side.
