---
title: "\"This value must be empty\": building requests that differ by type"
description: "Each message type allows different fields. Split the types so that a wrong combination cannot be built, and stop guarding with one if after another."
category: java-spring
date: 2025-07-01
updated: 2027-01-01
period: half
---

You send a request to an outside messaging API to save a message. Some work and some are refused. The error says that the image address must be empty. The user never added an image.

What happened is this: they started an image message and then switched the type to text. The image field disappeared from the screen, but its value stayed. A text message went out with an image address, and the other server does not accept that combination.

## One shape that holds everything

```java
public record MessageRequest(
        String type,       // TEXT, IMAGE, CAROUSEL
        String content,
        String imageUrl,
        List<Card> cards
) {}
```

There are three types and three optional fields. This shape can express more wrong combinations than right ones. A text with cards, or an image with no address, passes just as easily.

Start guarding with `if`, and every new type means reading every `if` again. Miss one, and the outside server tells you, after the user has already pressed Save.

## One shape for each type

```java
@JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "type")
@JsonSubTypes({
        @JsonSubTypes.Type(value = TextMessage.class, name = "TEXT"),
        @JsonSubTypes.Type(value = ImageMessage.class, name = "IMAGE"),
        @JsonSubTypes.Type(value = CarouselMessage.class, name = "CAROUSEL")
})
public sealed interface Message {}

public record TextMessage(@NotBlank @Size(max = 1000) String content)
        implements Message {}

public record ImageMessage(@NotBlank @Size(max = 300) String content,
                           @NotBlank String imageUrl)
        implements Message {}

public record CarouselMessage(@Size(min = 2, max = 6) List<@Valid Card> cards)
        implements Message {}
```

A text message now has no place to put an image address. There is no rule to check, because the wrong combination cannot exist. Length limits that differ by type also live where they belong.

It helps again when you convert to the outside format.

```java
ExternalPayload toPayload(Message message) {
    return switch (message) {
        case TextMessage m -> ExternalPayload.text(m.content());
        case ImageMessage m -> ExternalPayload.image(m.content(), m.imageUrl());
        case CarouselMessage m -> ExternalPayload.carousel(m.cards());
    };
}
```

With `sealed`, adding a new type stops this from compiling, so you do not have to hunt for places to change. It needs Java 21. On an older version, an enum that knows which fields it allows gives you much the same protection.

## In the browser, choose when you send

```js
const shapes = {
  TEXT: () => ({ content: form.content }),
  IMAGE: () => ({ content: form.content, imageUrl: form.imageUrl }),
  CAROUSEL: () => ({ cards: form.cards }),
}

const toRequest = () => ({ type: form.type, ...shapes[form.type]() })
```

People change the type and change it back, so do not erase what they typed. Include only what the chosen type needs at the moment of sending. Values that are not on the screen do not go out.

## What should the receiver do?

When a field arrives that is not needed, the server has two choices.

- Drop it quietly. This is kind to users but hides bugs in the screen.
- Refuse it. You learn about bugs at once, but people with an old page may be stuck.

For an API used only inside your own system, I recommend refusing. If many app versions call it, drop the value and log it. Spring Boot drops unknown fields by default, so you have to change a setting to refuse them.

## The outside rules will change

One day something passes your checks and is refused outside.

- Keep the rules in one place, and note which document they came from and when.
- Do not show the outside error as it is. Turn it into words the user can act on, and keep the original in the log.
- Keep one working request for each type. If there is a test environment, send them regularly. You will learn about a change before your users do.

When one request works and another does not, put them side by side and change one difference at a time. It is faster than guessing.
