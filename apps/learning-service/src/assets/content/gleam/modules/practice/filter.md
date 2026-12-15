# Keep qualifying scores

## Why this step matters

A referee has four score slips and needs to count the ones worth at least five points. Square brackets keep the slips in order. The commas show where one score ends and the next begins. A filter makes a new list by asking the same yes-or-no question of each slip.

Inside filter, `fn(score) { score >= 5 }` is a small function written exactly where we need it. It has no separate name. Each time the function runs, score refers to one entry. The two marks `>=` mean greater than or equal to. Circle each qualifying slip. Now put the original list aside. The next step, length, counts the circled slips. It never adds their points.

A list holds values of one type. The anonymous function inside filter tests each entry. Only scores that satisfy the comparison reach length.

## Trace the example

The predicate is evaluated once per entry. Its answers are false, true, true and false. The new list is [7, 5]. Only after filtering do you count it. Looking at the intermediate list helps distinguish a broken comparison from a broken count.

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

## Read the syntax

Square brackets form a list. The expression `fn(score) { score >= 5 }` creates an anonymous function with one parameter and a Boolean result. Here the compiler infers the parameter type from the list and the comparison.

The pipe puts the list in the first argument position. Read the call as list.filter applied to a list and a predicate. A predicate is a function that answers a yes-or-no question. The original list remains available even when the returned list is shorter.

## Try a change

Replace >= with > and predict which score disappears.

<details>
<summary>Compare your result</summary>

The score 5 drops out. Now just 7 qualifies and the count is 1. The result counts entries, not their sum.

</details>
