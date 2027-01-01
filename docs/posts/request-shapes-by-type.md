---
title: "\"이 값은 비어 있어야 합니다\": 종류마다 다른 요청을 안전하게 만들기"
description: "메시지 종류에 따라 허용되는 값이 다르다. if로 하나씩 막는 대신, 잘못된 조합을 만들 수 없게 타입을 나눈다."
category: java-spring
date: 2025-07-01
updated: 2027-01-01
period: half
---

외부 메시지 API에 저장 요청을 보낸다. 어떤 것은 되고 어떤 것은 거절된다. 오류에는 "이미지 주소는 비어 있어야 합니다"라고 적혀 있다. 사용자는 이미지를 넣지 않았다.

이미지 메시지를 만들다가 종류를 글 메시지로 바꾼 것이 원인이다. 화면에서 이미지 칸은 사라졌지만 값은 남아 있었다. 글 메시지에 이미지 주소가 함께 나갔고, 바깥 서버는 그 조합을 받지 않는다.

## 모든 것을 담는 하나의 모양

```java
public record MessageRequest(
        String type,       // TEXT, IMAGE, CAROUSEL
        String content,
        String imageUrl,
        List<Card> cards
) {}
```

종류가 세 개이고 선택 항목이 세 개다. 이 모양으로는 맞는 조합보다 틀린 조합을 더 많이 만들 수 있다. 글인데 카드가 있는 것, 이미지인데 주소가 없는 것도 모두 통과한다.

`if`로 막기 시작하면 종류가 늘 때마다 모든 `if`를 다시 봐야 한다. 하나를 빠뜨리면 바깥 서버가 대신 알려 준다. 그때는 이미 사용자가 저장을 누른 뒤다.

## 종류마다 모양을 나눈다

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

이제 글 메시지에는 이미지 주소를 넣을 자리가 없다. 규칙을 확인하는 코드를 쓰는 대신, 틀린 조합이 생길 수 없게 했다. 종류마다 다른 글자 수 제한도 각자의 자리에 적는다.

바깥으로 보낼 모양으로 바꿀 때도 도움이 된다.

```java
ExternalPayload toPayload(Message message) {
    return switch (message) {
        case TextMessage m -> ExternalPayload.text(m.content());
        case ImageMessage m -> ExternalPayload.image(m.content(), m.imageUrl());
        case CarouselMessage m -> ExternalPayload.carousel(m.cards());
    };
}
```

`sealed`로 묶어 두면 새 종류를 더했을 때 여기서 컴파일이 되지 않는다. 고칠 곳을 찾아다니지 않아도 된다. Java 21부터 쓸 수 있다. 그보다 낮은 버전이라면 종류를 enum으로 두고 enum이 허용 항목을 알게 하는 방법이 비슷한 효과를 낸다.

## 화면에서는 보낼 때 고른다

```js
const shapes = {
  TEXT: () => ({ content: form.content }),
  IMAGE: () => ({ content: form.content, imageUrl: form.imageUrl }),
  CAROUSEL: () => ({ cards: form.cards }),
}

const toRequest = () => ({ type: form.type, ...shapes[form.type]() })
```

사용자가 종류를 바꿨다가 되돌릴 수 있으므로 입력한 값을 바로 지우지 않는다. 대신 보낼 때 그 종류에 필요한 것만 담는다. 화면에 보이지 않는 값은 나가지 않는다.

## 받는 쪽은 어떻게 할까

필요 없는 값이 왔을 때 서버는 둘 중 하나를 고른다.

- 조용히 버린다. 사용자에게 편하지만 화면의 버그를 놓친다.
- 거절한다. 버그를 바로 알지만 옛 화면을 쓰는 사람이 막힐 수 있다.

내부에서만 쓰는 API라면 거절하는 쪽을 권한다. 여러 버전의 앱이 부르는 API라면 버리되 기록을 남긴다. Spring Boot는 기본으로 모르는 값을 버리므로 거절하려면 설정을 바꿔야 한다.

## 바깥의 규칙은 바뀐다

우리가 확인을 통과시켰는데 바깥에서 거절하는 날이 온다.

- 규칙을 한곳에 모으고 어느 문서의 언제 내용인지 적어 둔다.
- 바깥의 오류를 그대로 보여 주지 않는다. 사용자가 고칠 수 있는 말로 바꾸고, 원래 내용은 로그에 남긴다.
- 종류마다 성공하는 요청을 하나씩 모아 두고, 시험용 환경이 있으면 정기적으로 보내 본다. 규칙이 바뀐 것을 사용자보다 먼저 알 수 있다.

되는 요청과 안 되는 요청이 있을 때는 둘을 나란히 놓고 다른 값을 하나씩 바꿔 본다. 추측하는 것보다 빠르다.
