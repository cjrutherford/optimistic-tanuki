# Choose a message for every outcome

## What if the team has no points?

Our announcer wants a special message when the score is zero and a general message otherwise. Gleam lets a choice produce a value. `case` introduces the value to inspect. Each line inside its braces pairs a shape to look for, called a pattern, with an answer.

Read `0 -> "Waiting"` as “when the number is zero, use Waiting.” The dash and greater-than sign form an arrow pointing at the answer. The underscore `_` matches anything left over. We put it last so the more specific rule gets the first chance.

## Run on your computer

Keep the setup from the opening lesson. Replace the contents of `src/practice.gleam` with the complete program below and save it. Run the command again after every edit.

```gleam
import gleam/io

pub fn main() {
  let score = 0
  let status = case score {
    0 -> "Waiting"
    _ -> "Played"
  }
  io.println(status)
}
```

Run `gleam run --target javascript` from the project folder.

## Predict before you run

Could both messages appear for zero because the underscore also matches zero?

<details>
<summary>Check the reasoning</summary>

The first match supplies the answer. The rest are skipped. There is only one display instruction.

</details>

### Expected output

```text
Waiting
```

## Read the syntax

Begin on the right of the second equals sign. Inspect score, compare with zero and take the first matching answer. The closing brace ends the choice. Give that answer the name status. Only then does the final line display it.

Gleam checks that the choice covers every possible input and that the answers agree on their type. Both answers are text. There is also a limit to what a checker knows. A negative number fits the catch-all pattern just as easily as a positive score. Our league still has to decide whether that makes sense.

## Try a change

Try 8 and then -1. Now remove the entire underscore line. Why would the checker complain even if you put zero back?

<details>
<summary>Compare your result</summary>

Both values give Played. Without the fallback the choice only describes zero and leaves other integers uncovered. Restore the fallback. Later you can add a rule for invalid entries before it.

</details>
