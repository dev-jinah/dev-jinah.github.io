---
title: "Moving thousands of items with a script that can stop halfway"
description: "Even a throwaway script deserves care when it touches production data. Thirty lines with a preview, a way to resume and a check."
category: infra
date: 2022-11-27
updated: 2027-01-01
origin: ["https://it1jina.tistory.com/225"]
---

You need to move files from an old server to a new one, and the list has thousands of entries. A loop that copies one at a time seems enough. What if the network drops at number 2,000? Do you start again, or try to work out how far you got?

It is tempting to be careless because you will run it only once. Yet scripts like this make the biggest changes to production data, often with no review and no tests.

## The whole thing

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

The part that does the moving goes into functions.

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

Here it is with three items. I made `b` fail the first time on purpose.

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

## By default it does nothing

Without `--run`, it only shows what it would do. A script that is safe only when you remember `--dry-run` will hurt you on the day you forget. Make the safe way the default.

## It can carry on

Successes go into a file and are skipped next time. You do not have to make a separate list of failures. Just repeat the same command until it succeeds.

If it stops after copying but before writing that down, one item is copied again. So running `copy_one` twice must give the same result. Overwriting is fine. Appending is not.

## Copied is not the same as moved

Read the item back from the new server and compare the content. This catches an upload that returned 200 with the file cut short. Comparing only the number of files would miss it.

Do not delete the originals. Do that separately, after watching for a few days.

## The settings on the first line

`set -euo pipefail` keeps failures from hiding.

- `-e`: stop when a command fails.
- `-u`: stop when a variable was never set. It prevents the accident where `DIR` is empty in `rm -rf "$DIR/"`.
- `pipefail`: notice failures in the middle of a pipe. Without it, `false | true` counts as success.

`-e` does not stop in every case. It lets a failure pass inside an `if` or before `&&`. That is why `verify_one` has its own `|| return 1`.

Always put variables in double quotes. Without them, a file name with a space becomes two names. `shellcheck` finds most mistakes like this. The script above passes with no warnings.

## Decide before you run it

- Try ten items and time them. At two seconds each, 5,000 items take nearly three hours.
- Decide what to do about data that is created or changed while you are moving. A common way is to move everything once, then pause briefly at the end and move only what changed.
- Write down how to go back.
- Limit the speed, so that the servers are not overloaded.

If the data has to be transformed in complicated ways or goes through many steps, it is time to leave shell scripts and use a language you can test in. For running one command safely many times, a shell is enough.
