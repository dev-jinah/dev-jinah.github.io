---
title: "Your API response needs a maximum size"
description: "Responses grow with the data. Set a limit, work backwards to the input rules, and never throw away what the user typed."
category: java-spring
date: 2024-01-01
updated: 2027-01-01
period: half
---

A response that was 2 KB at launch is 2 MB a few years later, because nobody decided how large it could be. People added one tag and one address at a time. Then one day a proxy or cache in the middle refuses it.

## Set the limit first

Start from what the receiving side can handle: proxy buffers, the largest item your cache accepts, how long a phone user will wait. Let us say 200 KB.

## Work backwards

List what goes into the response and multiply by the maximum.

| Item | Max length | Max count | Size |
| --- | --- | --- | --- |
| Name | 100 characters | 1 | 300 bytes |
| Tags | 30 characters | 40 | 3,720 bytes |
| Description | 4,000 characters | 1 | 12,000 bytes |

Three things are easy to forget.

- **A Korean character takes three bytes in UTF-8.** Count characters and bytes separately.
- **JSON symbols take space.** Every value in a list adds two quotes and a comma, which is 3 bytes. For 40 tags, that is 120.
- **Escaping makes text longer.** A quote or a line break turns into two characters.

If the total stays under 200 KB, the limits are good. If not, allow fewer items or split the request.

## Stop it on the way in

```java
public record ProductRequest(
        @NotBlank @Size(max = 100) String name,
        @Size(max = 40) List<@NotBlank @Size(max = 30) String> tags,
        @Size(max = 4000) String description) {}
```

Checking the size while building the response is too late. The data is already stored, and all you can do is fail. Check when it is saved, while the user can still fix it.

Check in both the form and the API. The form's limit helps the user. The API's limit protects the data.

## Do not throw away what they typed

If you show an error and then close the editor, the user has to start again. Keep the form open and say which item is over, and by how much. Showing how many are left from the start is even better.

## Data that is already too large

Look at existing data before you add a limit. If some of it is over, its owners will not be able to change anything else either. Clean it up first, or block only changes that make it larger.

## Use pages for lists

Limiting each item does not stop a list from growing. Set the maximum page size on the server. If you accept `size=100000`, paging achieves nothing.

## Keep watching

```nginx
log_format api '$request_method $uri $status $bytes_sent $request_time';
```

Write the number of bytes sent to the access log, and look at the largest 1%. The average hides the problem behind many small responses. When an API passes 70% of the limit, you can talk about it before it breaks.
