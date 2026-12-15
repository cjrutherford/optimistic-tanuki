# Test an average without rounding it

Separate calculation from display so you can check a result without parsing a printed sentence. Return both the total and the count. Comparing these integers reveals which part failed even when two mistakes happen to produce the right average.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `main.nim`. Let’s Go grades the quiz below. Your program runs locally.

```nim
import std/options

proc stats(days: openArray[Option[int]]): tuple[total, count: int] =
  for day in days:
    if day.isSome:
      result.total += day.get
      inc result.count

doAssert stats([none(int)]) == (0, 0)
doAssert stats([some(0)]) == (0, 1)
doAssert stats([some(-2), some(5)]) == (3, 2)
echo "checks passed"
```

Run `nim c -r --hints:off main.nim` from the project folder.

### Expected output

```text
checks passed
```

## Read the syntax

A `tuple[total, count: int]` returns two named integers together. Both start at zero inside result. You can use `result.total` to update just one field. The pair `(0, 1)` in the check is a tuple literal in field order.

`doAssert` takes a condition. Equality uses two equals signs. A single equals sign assigns a value. A failed assertion stops execution before the final echo, making a broken assumption observable even if nobody reads the intermediate totals.

## Try a change

Move inc result.count outside the if but inside the loop. Predict the first assertion that fails.

<details>
<summary>Compare your result</summary>

The missing-only case becomes (0, 1). Restore the indentation and add an empty sequence check. Both an empty input and an all-missing input should produce (0, 0).

</details>
