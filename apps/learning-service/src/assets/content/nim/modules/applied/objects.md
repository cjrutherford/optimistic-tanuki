# Keep the day with the reading

A plain list of temperatures loses the day labels when you filter it. Define an object with a label and an optional value. A constructor names each field, so you can read the meaning of a missing entry without hunting for a parallel list.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `main.nim`. Let’s Go grades the quiz below. Your program runs locally.

```nim
import std/options

type Day = object
  label: string
  temp: Option[int]

let week = @[Day(label: "Mon", temp: some(0)),
             Day(label: "Tue", temp: none(int))]
for day in week:
  if day.temp.isSome:
    echo day.label, " ", day.temp.get
```

Run `nim c -r --hints:off main.nim` from the project folder.

### Expected output

```text
Mon 0
```

## Read the syntax

The declaration `type Day = object` introduces a named record. Its indented fields pair names with types. `Day(label: "Mon", temp: some(0))` constructs one record. The field labels in the constructor let you supply values by name.

Read `day.temp.isSome` in two steps. Select the temp field, then call isSome on that option. The two dots look alike, yet the first is field access and the second invokes a procedure. Follow the type of the value after each step.

## Try a change

Add Wednesday with -2 and make Monday missing. Keep the labels in order.

<details>
<summary>Compare your result</summary>

Only Wed -2 should appear. The object stays intact through the loop. An index into a separately filtered sequence could accidentally report Monday as the cold day.

</details>
