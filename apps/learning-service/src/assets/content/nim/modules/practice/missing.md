# Distinguish a missing reading from zero

An absent sensor value and a real zero need different representations. Option[int] can contain an integer or nothing. Check isSome before calling get.

## Trace the example

There are two questions. Was a reading recorded? If so, what number was recorded? Calling get before deciding the first question breaks the program on a missing value. Replacing missing readings with zero would quietly lower the average in the next exercise.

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

## Read the syntax

The slash in `import std/options` locates the options module in the standard library. `Option[int]` chooses the integer version of a container that represents presence or absence. The compiler can infer that type from `some(0)`. With no value to infer from, `none(int)` names the type explicitly.

The expression `value.isSome` reads like a field but calls a procedure with value as its argument. The same shortcut applies to get. The missing return type on report means the procedure is used for its effect, printing a line.

## Try a change

Add a reading of minus three to the report.

<details>
<summary>Compare your result</summary>

Use report(some(-3)). A negative number is still present. Calling get on none would fail.

</details>
