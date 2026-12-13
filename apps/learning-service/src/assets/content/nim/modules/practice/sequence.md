# Collect warm days

The @ prefix creates a sequence. Start with an empty typed sequence because there are no values from which to infer its element type. Add only readings at or above the threshold.

## Trace the example

Start with an empty result. The first day fails the comparison, the second contributes 22, the third contributes exactly 20 and the last fails. The order is preserved. Appending to a separate sequence also leaves the original available for checking the rejected days.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `main.nim`. Let’s Go grades the quiz below. Your program runs locally.

```nim
let days = @[16, 22, 20, 14]
var warm: seq[int] = @[]
for day in days:
  if day >= 20:
    warm.add(day)
echo warm
```

Run `nim c -r --hints:off main.nim` from the project folder.

### Expected output

```text
@[22, 20]
```

## Read the syntax

Compare `[16, 22]`, a fixed array, with `@[16, 22]`, a sequence that can grow. In `seq[int]` the brackets specify the element type. In `days[0]` they instead select an element. Empty `@[]` has no first element to reveal its type.

The colon after `for day in days` opens a block. A second level of indentation places the add call inside the condition. Nim can read `warm.add(day)` as `add(warm, day)`. The dot is a convenient way to put the thing being changed first.

## Try a change

Raise the threshold to 23, then lower it to 16.

<details>
<summary>Compare your result</summary>

At 23 the sequence is empty. At 16 it contains 16, 22 and 20 in input order. Place echo outside the loop to print once.

</details>
