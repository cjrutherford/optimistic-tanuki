# Follow a collection through a procedure

Use a var parameter when the caller should observe a change. Here a reading outside the accepted range becomes missing. The loop uses mitems to visit writable entries. The range includes both endpoints.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `main.nim`. Let’s Go grades the quiz below. Your program runs locally.

```nim
import std/options

proc clean(days: var seq[Option[int]]) =
  for day in days.mitems:
    if day.isSome and day.get notin -40..50:
      day = none(int)

var days = @[some(-40), some(51), some(0)]
clean(days)
for day in days:
  echo day.isSome
```

Run `nim c -r --hints:off main.nim` from the project folder.

### Expected output

```text
true
false
true
```

## Read the syntax

The keyword var does two jobs here. At a declaration it makes a local binding mutable. In `days: var seq[Option[int]]` it allows the procedure to change the caller’s sequence. The caller therefore has to supply a writable variable.

`mitems` yields writable entries. The expression `day.get notin -40..50` checks whether the number is outside a range that includes both endpoints. The left side of and must succeed before the right side is evaluated. Reversing the order could attempt get on a missing day.

## Try a change

Add none(int) and some(50). Call clean twice. Should the second call change anything?

<details>
<summary>Compare your result</summary>

The two new flags are false and true. A second pass changes nothing. Short-circuit evaluation prevents get from being evaluated on an absent reading.

</details>
