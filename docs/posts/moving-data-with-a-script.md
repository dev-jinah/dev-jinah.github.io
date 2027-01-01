---
title: "데이터 수천 건을 옮기는 스크립트, 중간에 멈춰도 괜찮게"
description: "한 번 쓰고 버릴 스크립트라도 운영 데이터를 만진다면 다르게 만든다. 미리 보기, 이어서 하기, 확인하기를 넣은 30줄."
category: infra
date: 2022-11-27
updated: 2027-01-01
origin: ["https://it1jina.tistory.com/225"]
---

기존 서버의 파일을 새 서버로 옮겨야 한다. 목록은 수천 개다. 반복문으로 하나씩 복사하면 될 것 같은데, 2,000번째에서 네트워크가 끊기면 어떻게 할까? 처음부터 다시 할까, 어디까지 했는지 찾아볼까?

한 번 쓸 스크립트라고 대충 만들기 쉽다. 그런데 운영 데이터를 가장 크게 바꾸는 코드가 바로 이런 스크립트다. 검토도 테스트도 없이 실행되는 일이 많다.

## 전체 모습

```bash
#!/usr/bin/env bash
set -euo pipefail

list=${1:?usage: move.sh <list> [--run]}
run=${2:-}
done_file="$list.done"
touch "$done_file"
failed=0

while IFS= read -r key || [[ -n $key ]]; do
  [[ -z $key ]] && continue
  grep -Fxq -- "$key" "$done_file" && continue

  if [[ $run != --run ]]; then
    printf 'would move: %s\n' "$key"
    continue
  fi

  if copy_one "$key" && verify_one "$key"; then
    printf '%s\n' "$key" >> "$done_file"
  else
    printf 'failed: %s\n' "$key" >&2
    failed=$((failed + 1))
  fi
done < "$list"

printf 'done: %s, failed: %s\n' "$(wc -l < "$done_file")" "$failed"
(( failed == 0 ))
```

실제로 옮기는 부분은 함수로 나눈다.

```bash
copy_one() {
  curl -fsS --max-time 30 "$OLD_URL/files/$1" -o "$TMP/file" &&
    curl -fsS --max-time 30 -T "$TMP/file" "$NEW_URL/files/$1"
}

verify_one() {
  local new
  new=$(curl -fsS --max-time 30 "$NEW_URL/files/$1" | sha256sum) || return 1
  [[ $new == "$(sha256sum < "$TMP/file")" ]]
}
```

세 건으로 시험한 결과다. `b`는 처음에 일부러 실패하게 했다.

```text
$ ./move.sh keys.txt
would move: a 1
would move: b
would move: c

$ ./move.sh keys.txt --run
failed: b
done: 2, failed: 1

$ ./move.sh keys.txt --run
done: 3, failed: 0
```

## 기본은 아무것도 하지 않는다

`--run`을 붙이지 않으면 무엇을 할지만 보여 준다. 반대로 `--dry-run`을 붙여야 안전한 스크립트는 깜빡한 날 사고가 난다. 안전한 쪽을 기본으로 둔다.

## 이어서 할 수 있다

성공한 것은 파일에 적고 다음 실행에서 건너뛴다. 실패한 것만 다시 하려고 목록을 따로 만들지 않아도 된다. 같은 명령을 성공할 때까지 반복하면 된다.

복사한 다음 기록하기 직전에 멈추면 그 한 건은 다시 복사된다. 그래서 `copy_one`은 두 번 해도 결과가 같아야 한다. 덮어쓰는 것은 괜찮고, 더하는 것은 안 된다.

## 복사했다와 옮겨졌다는 다르다

새 서버에서 다시 읽어 내용이 같은지 비교한다. 업로드가 200으로 끝났는데 파일이 잘려 있는 경우를 여기서 잡는다. 개수만 세어 맞추면 이런 문제를 놓친다.

원본은 지우지 않는다. 지우는 일은 며칠 지켜본 뒤 따로 한다.

## 첫 줄의 설정

`set -euo pipefail`은 실패를 숨기지 않게 한다.

- `-e`: 실패한 명령이 있으면 멈춘다.
- `-u`: 정하지 않은 변수를 쓰면 멈춘다. `rm -rf "$DIR/"`에서 `DIR`이 비어 있는 사고를 막는다.
- `pipefail`: 파이프 중간의 실패도 알아챈다. 이 설정이 없으면 `false | true`는 성공이다.

`-e`는 모든 경우에 멈추지는 않는다. `if`나 `&&` 앞에 있는 명령의 실패는 넘어간다. 그래서 `verify_one`에는 `|| return 1`을 직접 적었다.

변수는 늘 큰따옴표로 감싼다. 이름에 빈칸이 있는 파일은 따옴표가 없으면 두 개로 나뉜다. `shellcheck`로 검사하면 이런 실수를 대부분 찾아 준다. 위의 스크립트도 경고 없이 통과했다.

## 실행하기 전에 정할 것

- 열 건으로 먼저 해 보고 시간을 잰다. 한 건에 2초면 5,000건은 세 시간 가까이 걸린다.
- 옮기는 동안 새로 생기거나 바뀌는 데이터는 어떻게 할지 정한다. 한 번 모두 옮기고, 마지막에 잠깐 멈춘 다음 바뀐 것만 다시 옮기는 방법이 흔하다.
- 되돌리는 방법을 적어 둔다.
- 서버에 부담을 주지 않도록 속도를 조절한다.

데이터가 복잡하게 변하거나 여러 단계를 거친다면 쉘 스크립트를 벗어날 때다. 테스트를 쓸 수 있는 언어로 만든다. 한 줄짜리 명령을 안전하게 여러 번 실행하는 일이라면 쉘이 충분하다.
