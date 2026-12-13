# Pass a score through a pipeline

The last expression in a function supplies its result. The pipe operator passes that result to the next call as its first argument. Convert the integer to a string before printing.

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

## Try a change

Insert another bonus step before int.to_string.

<details>
<summary>Compare your result</summary>

You should get 11. Moving the new step after int.to_string would pass a String to a function expecting an Int.

</details>
