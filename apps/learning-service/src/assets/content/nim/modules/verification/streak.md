# Independent project · Detect a warm spell

Find the longest consecutive run of temperatures at least 20. Missing values break a streak. Use two counters so a cold final day does not erase the best run. Write a procedure that also works with an empty sequence.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `main.nim`. Let’s Go grades the quiz below. Your program runs locally.

<details>
<summary>Show a reference implementation</summary>

```nim
import std/options

proc longest(days: openArray[Option[int]]): int =
  var current = 0
  for day in days:
    if day.isSome and day.get >= 20:
      inc current
      result = max(result, current)
    else:
      current = 0

echo longest([some(21), none(int), some(20), some(24), some(8)])
```

Run `nim c -r --hints:off main.nim` from the project folder.

### Expected output

```text
2
```

</details>

## Read the syntax

A procedure returning int begins with result initialized to zero. current belongs to this call and survives between iterations. `inc current` changes it in place. `max(result, current)` returns a number, so you must assign that number back to keep the best run.

The indentation of else connects it to the warm-day condition. Reset only current there. Resetting both variables loses the best earlier run. Drawing two columns, one for each variable, exposes which value has to survive a cold day.

## Try a change

Try two warm days separated by a missing day. Then try three days exactly at the threshold.

<details>
<summary>Compare your result</summary>

Expect 1 and 3. Check an all-missing input gives 0. Filtering out absent readings first would incorrectly join two different stretches. Trace current and result on paper after each reading.

</details>
