# Distinguish a missing reading from zero

An absent sensor value and a real zero need different representations. Option[int] can contain an integer or nothing. Check isSome before calling get.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `main.nim`. Let’s Go grades the quiz below. Your program runs locally.

```nim
import std/options

proc report(value: Option[int]) =
  if value.isSome:
    echo value.get, " C"
  else:
    echo "missing"

report(none(int))
report(some(0))
```

Run `nim c -r --hints:off main.nim` from the project folder.

### Expected output

```text
missing
0 C
```

## Try a change

Add a reading of minus three to the report.

<details>
<summary>Compare your result</summary>

Use report(some(-3)). A negative number is still present. Calling get on none would fail.

</details>
