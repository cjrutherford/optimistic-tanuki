# Track two results in one fold

When you drop bad entries, a total alone can hide how much was discarded. Use a tuple to carry both the sum and the number of rejected entries. Destructure the tuple inside the function and return a new pair on each step.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `src/practice.gleam`. Let’s Go grades the quiz below. Your program runs locally.

```gleam
import gleam/io
import gleam/int
import gleam/list

fn add(state: #(Int, Int), text: String) -> #(Int, Int) {
  let #(total, bad) = state
  case int.parse(text) {
    Ok(n) -> #(total + n, bad)
    Error(_) -> #(total, bad + 1)
  }
}

pub fn main() {
  let #(total, rejected) =
    ["2", "x", "5"] |> list.fold(#(0, 0), add)
  io.println(int.to_string(total))
  io.println(int.to_string(rejected))
}
```

Run `gleam run --target javascript` from the project folder.

### Expected output

```text
7
1
```

## Read the syntax

The hash before parentheses creates a tuple. In a type position `#(Int, Int)` means a pair of integers. In a value position `#(0, 0)` supplies two starting values. In a pattern `let #(total, bad) = state` unpacks a pair by position.

Each branch constructs a new tuple. One component changes while the other is copied into the next state. Because both are integers the compiler cannot tell if you accidentally swap them. Test with unequal values to expose that mistake.

## Try a change

Replace the input with two invalid entries and one real zero. Write down the tuple after every entry.

<details>
<summary>Compare your result</summary>

Starting at #(0, 0), the states are #(0, 1), #(0, 2) and #(0, 2). An error branch that returns #(0, 1) would lose earlier results.

</details>
