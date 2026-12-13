# Keep qualifying scores

A list holds values of one type. The anonymous function inside filter tests each entry. Only scores that satisfy the comparison reach length.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `src/practice.gleam`. Let’s Go grades the quiz below. Your program runs locally.

```gleam
import gleam/io
import gleam/int
import gleam/list

pub fn main() {
  [4, 7, 5, 3]
  |> list.filter(fn(score) { score >= 5 })
  |> list.length
  |> int.to_string
  |> io.println
}
```

Run `gleam run --target javascript` from the project folder.

### Expected output

```text
2
```

## Try a change

Replace >= with > and predict which score disappears.

<details>
<summary>Compare your result</summary>

The score 5 drops out. Now just 7 qualifies and the count is 1. The result counts entries, not their sum.

</details>
