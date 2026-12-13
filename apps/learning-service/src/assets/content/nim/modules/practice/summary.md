# Project · Summarize a week

Count only present readings. Pass a sequence to a procedure as an openArray so it can also read an array. Guard the division when every day is missing.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `main.nim`. Let’s Go grades the quiz below. Your program runs locally.

```nim
import std/options

proc average(days: openArray[Option[int]]) =
  var total, count: int
  for day in days:
    if day.isSome:
      total += day.get
      inc count
  if count == 0:
    echo "no data"
  else:
    echo total / count

average(@[some(12), none(int), some(18)])
```

Run `nim c -r --hints:off main.nim` from the project folder.

### Expected output

```text
15.0
```

## Try a change

Try two missing days. Then average a real zero and 18 alongside one missing day.

<details>
<summary>Compare your result</summary>

The first run prints no data. The second prints 9.0. Dividing by the length of the entire sequence would give 6.0.

</details>
