# Independent project · Publish a round summary

Process a list of score strings once. Accept integers from 0 through 10, skip the literal "skip" without penalty and count every other entry as rejected. Print the sum and rejection count on separate lines. Decide how to represent the running state before reading the reference.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `src/practice.gleam`. Let’s Go grades the quiz below. Your program runs locally.

<details>
<summary>Show a reference implementation</summary>

```gleam
import gleam/io
import gleam/int
import gleam/list

fn score(state: #(Int, Int), entry: String) -> #(Int, Int) {
  let #(points, bad) = state
  case entry {
    "skip" -> state
    _ -> case int.parse(entry) {
      Ok(n) if n >= 0 && n <= 10 -> #(points + n, bad)
      _ -> #(points, bad + 1)
    }
  }
}

pub fn main() {
  let entries = ["7", "skip", "11", "0", "bad", "4"]
  let #(points, bad) = list.fold(entries, #(0, 0), score)
  io.println(int.to_string(points))
  io.println(int.to_string(bad))
}
```

Run `gleam run --target javascript` from the project folder.

### Expected output

```text
11
2
```

</details>

## Read the syntax

The outer case matches the literal string "skip" before any parsing. The wildcard introduces the remaining cases. The nested case then operates on a different type, the Result from int.parse. Its wildcard handles both a failed parse and an integer outside the guard.

The score function is passed by name to fold. Its signature must accept the previous tuple and one string and return a tuple of the same shape. The final let pattern unpacks that tuple for display. Rename bad to rejected in the final pattern and print call to see which names are local.

## Try a change

Try ["skip", "-1", "10", "10"] and an empty list. Explain why changing the order of the entries should preserve the result.

<details>
<summary>Compare your result</summary>

The first run gives 20 and 1. The empty list gives 0 and 0. Each entry either adds a fixed number, increments the second count or does nothing. None of those decisions depends on earlier entries.

</details>
