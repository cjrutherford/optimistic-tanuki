# Pass a score through a pipeline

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
