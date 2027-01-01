---
title: "CDN은 왜 빠르고, 왜 예전 파일을 보여 줄까"
description: "CloudFront를 예로 캐시 키, Cache-Control, 배포 후 갱신까지. 풀스택 개발자가 알아야 할 만큼만 정리했다."
category: infra
date: 2023-02-08
updated: 2027-01-01
origin: ["https://it1jina.tistory.com/256", "https://it1jina.tistory.com/257", "https://it1jina.tistory.com/277"]
---

CDN을 쓰면 빨라진다는 설명은 2023년 필기에도 있다. 그런데 실제로 쓰다 보면 다른 질문을 더 자주 하게 된다. 배포했는데 왜 예전 화면이 나올까? 이 글은 그 질문에서 시작한다.

## CDN이 하는 일

```text
첫 번째 사용자:  브라우저 → 엣지 서버(없음) → 원본 서버
두 번째 사용자:  브라우저 → 엣지 서버(있음)
```

서울에서 미국까지 다녀오는 시간을 줄이려면 가까운 곳에 복사본을 두면 된다. 원본 서버의 부담도 함께 줄어든다.

필기에는 CDN이 이미지와 동영상을 위한 것처럼 적혀 있다. 캐시할 수 없는 API도 CDN을 거치면 빨라질 수 있다. 사용자는 가까운 엣지와 연결을 맺고, 엣지와 원본은 미리 맺어 둔 연결을 다시 쓰기 때문이다.

## 무엇을 같은 요청으로 볼까

엣지 서버는 **캐시 키**로 저장된 파일을 찾는다. 기본은 도메인과 경로이고, 쿼리 문자열이나 헤더, 쿠키를 더할 수 있다.

- 너무 많이 넣으면 거의 모든 요청이 새로운 요청이 되어 캐시가 소용없다.
- 너무 적게 넣으면 다른 내용을 보여 준다. 언어에 따라 응답이 다른데 언어를 키에 넣지 않으면, 한국어 사용자가 영어 화면을 볼 수 있다.

가장 위험한 실수는 로그인한 사람의 응답을 캐시하는 것이다. 다른 사람에게 그대로 나갈 수 있다. 개인 정보가 담긴 응답에는 이렇게 적는다.

```text
Cache-Control: private, no-store
```

## 배포했는데 예전 화면이 나온다

Vue로 빌드하면 파일 이름에 내용으로 만든 값이 붙는다.

```text
index.html
assets/index-B3x9kQ2a.js
```

파일마다 캐시 방법을 다르게 정하면 문제가 풀린다.

| 파일 | 설정 | 이유 |
| --- | --- | --- |
| `assets/*` | `public, max-age=31536000, immutable` | 내용이 바뀌면 이름도 바뀐다 |
| `index.html` | `no-cache` | 매번 새 버전이 있는지 확인한다 |

`no-cache`는 저장하지 말라는 뜻으로 오해하기 쉽다. 저장은 하되 쓰기 전에 원본에 확인하라는 뜻이다. 저장하지 않게 하려면 `no-store`를 쓴다.

```bash
aws s3 sync dist/assets s3://example-web/assets \
  --cache-control "public,max-age=31536000,immutable"
aws s3 cp dist/index.html s3://example-web/index.html \
  --cache-control "no-cache"
```

순서도 중요하다. 새 `index.html`이 먼저 올라가면 아직 없는 파일을 찾게 된다. 예전 `assets`도 바로 지우지 않는다. 화면을 열어 둔 사용자가 예전 파일을 요청할 수 있다.

급하게 지워야 할 때는 무효화를 쓴다.

```bash
aws cloudfront create-invalidation --distribution-id EXAMPLE --paths "/index.html"
```

다만 무효화는 엣지의 캐시만 지운다. 사용자 브라우저에 저장된 파일은 그대로 남는다.

## S3를 직접 열어 두지 않기

CloudFront 뒤에 S3를 두면서 버킷까지 공개하면 CDN을 건너뛰고 접속할 수 있다. **원본 접근 제어**(OAC)를 쓰면 CloudFront만 버킷을 읽는다. 예전 글에 많이 나오는 OAI는 이전 방식이고, AWS는 OAC를 권장한다.

사용자 도메인을 연결할 때는 인증서를 **버지니아 북부(us-east-1)** 리전의 ACM에서 만들어야 한다. 서울 리전에서 만든 인증서는 CloudFront 목록에 나오지 않는다.

## 캐시가 됐는지 확인하기

```bash
curl -sI https://www.example.com/assets/index-B3x9kQ2a.js
```

```text
cache-control: public,max-age=31536000,immutable
x-cache: Hit from cloudfront
age: 5230
```

`x-cache`가 `Hit`이면 엣지가 답한 것이고, `Miss`면 원본까지 다녀온 것이다. `age`는 캐시에 머문 시간이다. 화면이 이상할 때는 코드를 의심하기 전에 이 세 줄부터 본다.

## 엣지에서 코드를 실행하기

2023년 3월 필기에는 엣지 클라우드를 공부하려면 IoT, 빅데이터, 딥러닝까지 알아야 한다고 적혀 있다. 웹 개발자라면 더 작은 것부터 시작할 수 있다. 사용자와 가까운 곳에서 짧은 코드를 실행하는 일이다.

| | CloudFront Functions | Lambda@Edge |
| --- | --- | --- |
| 어울리는 일 | 주소 바꾸기, 헤더 추가, 간단한 확인 | 외부 호출이나 더 긴 처리 |
| 실행 시간 | 아주 짧다 | 실행 위치에 따라 최대 5초 또는 30초 |
| 언어 | JavaScript | Node.js, Python |

엣지에 모든 것을 옮길 필요는 없다. 데이터베이스가 서울에 있다면 뉴욕의 엣지에서 실행한 코드도 결국 서울까지 다녀와야 한다. 데이터가 필요 없거나 가까이에 복사본이 있는 일이 잘 맞는다.

## 참고 자료

- [CloudFront: S3 원본 접근 제한](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-restricting-access-to-s3.html)
- [MDN: HTTP 캐싱](https://developer.mozilla.org/ko/docs/Web/HTTP/Guides/Caching)
