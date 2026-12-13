# Project · Score a round

Parse each entry before adding it. A fold starts with the given total and returns a new total at each step. A bad entry leaves it unchanged.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `src/practice.gleam`. Let’s Go grades the quiz below. Your program runs locally.

```gleam
import gleam/io
import gleam/int
import gleam/list

fn add_score(total: Int, text: String) -> Int {
  case int.parse(text) {
    Ok(score) -> total + score
    Error(_) -> total
  }
}

pub fn main() {
  ["4", "skip", "7"]
  |> list.fold(0, add_score)
  |> int.to_string
  |> io.println
}
```

Run `gleam run --target javascript` from the project folder.

### Expected output

```text
11
```

## Try a change

Add "-3" to the list. Then reject negative scores by adding a guard to the first case.

<details>
<summary>Compare your result</summary>

Initially you get 8. Use Ok(score) if score >= 0 -> total + score and a final \_ -> total to handle both negative numbers and errors. The new total is 11.

</details>
