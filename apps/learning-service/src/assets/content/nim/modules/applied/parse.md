# Turn sensor text into a reading

A line from a sensor is text. Strip whitespace before parsing. Catch ValueError around the conversion so a broken line becomes a missing reading and later lines still run. Keep the error handling narrow enough to expose unrelated bugs.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `main.nim`. Let’s Go grades the quiz below. Your program runs locally.

```nim
import std/[strutils, options]

proc readTemp(raw: string): Option[int] =
  try:
    result = some(parseInt(raw.strip))
  except ValueError:
    result = none(int)

for raw in [" 8 ", "?", "-2"]:
  echo readTemp(raw).get(99)
```

Run `nim c -r --hints:off main.nim` from the project folder.

### Expected output

```text
8
99
-2
```

## Read the syntax

The grouped import `std/[strutils, options]` brings in two modules. A proc with a result type has an implicit variable called result. Either branch can set it. The try block surrounds code that can raise an exception. `except ValueError:` handles only that category.

Evaluate `some(parseInt(raw.strip))` from the inside out. Trimming produces text, parsing produces an integer, and wrapping makes an optional integer. If parsing fails, some is never called. The handler supplies an absent value.

## Try a change

Replace the display fallback of 99 with the word missing. Try a real reading of 99 and an empty line.

<details>
<summary>Compare your result</summary>

Save readTemp(raw) in a binding, then branch on isSome and echo the value or "missing". The original display cannot tell a valid 99 from a failed conversion. Keep Option until the last moment.

</details>
