# Pass a score through a pipeline

## Why this step matters

Last time we put one pair of parentheses inside another. Now imagine three volunteers in a line. One adds a bonus, one writes the result as digits and one displays it. The mark `|>` means “hand the answer on the left to the job on the right.” We can follow the work in the same order it happens.

The new function `bonus` names a rule. Its input has a temporary name, score. The colon says score must be an integer. The arrow says an integer comes back. Its body ends with the answer, so `bonus(7)` gives 9. Read `7 |> bonus` as another spelling of that call. Now cover everything to the right of bonus, slide your finger one stage at a time and say whether you are holding a number or text.

The last expression in a function supplies its result. The pipe operator passes that result to the next call as its first argument. Convert the integer to a string before printing.

## Trace the example

Follow the types as you follow the values. The pipeline starts with Int 7, continues with Int 9, changes to the string "9" and passes that to println. If the compiler highlights a pipe, compare the value coming from its left with the argument expected on its right.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `src/practice.gleam`. Let’s Go grades the quiz below. Your program runs locally.

```gleam
import gleam/io
import gleam/int

fn bonus(score: Int) -> Int {
  score + 2
}

pub fn main() {
  7 |> bonus |> int.to_string |> io.println
}
```

Run `gleam run --target javascript` from the project folder.

### Expected output

```text
9
```

## Read the syntax

In `fn bonus(score: Int) -> Int`, the colon annotates a parameter and the arrow introduces the result type. The final expression supplies the result. With no pub prefix the helper is private to this module.

The pipeline `7 |> bonus |> int.to_string` can also be written `int.to_string(bonus(7))`. Follow one stage at a time. The pipe passes a value to a function and the compiler checks that the previous result fits the next input. Nothing in the pipeline changes the original 7.

## Try a change

Insert another bonus step before int.to_string.

<details>
<summary>Compare your result</summary>

You should get 11. Moving the new step after int.to_string would pass a String to a function expecting an Int.

</details>
