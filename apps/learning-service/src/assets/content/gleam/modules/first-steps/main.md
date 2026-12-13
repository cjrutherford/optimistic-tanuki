# How Gleam works · Print the scoreboard title

## Why learn Gleam?

Gleam is a typed functional language. You build a result by passing values into functions and using the values they return. When the scoreboard changes, a function can take the previous score and a turn, then return the next score. The previous value remains available. This makes it possible to replay a round and ask exactly which turn changed the total.

Gleam also asks you to describe alternatives as data. An integer parser can return a successful number or an error. Pattern matching makes you decide how each case affects the scoreboard. This requires more thought up front than assuming every input will work.

## How this program runs

Gleam can compile for the Erlang runtime or for JavaScript. This course selects JavaScript. The build tool resolves project dependencies and checks the types of functions and calls. It then generates JavaScript and uses Node.js to run the example. Node executes the generated code. You edit the Gleam file.

The first example prints a line, which changes the outside world. Later you will separate computation from printing. This lets a score calculation be tested without capturing terminal output.

## Run on your computer

If you completed the opening module, keep the same folder and tools. Replace the previous program with this one. The setup below is for readers starting here.

Install [Gleam](https://gleam.run/getting-started/installing/) and Node.js. Check `gleam --version` and `node --version`. These examples use Gleam 1.19.2 with the JavaScript target. In a terminal run `gleam new practice`, then `cd practice`. Stay beside gleam.toml and allow the first run to download dependencies.

Save this as `src/practice.gleam`. Let’s Go grades the quiz below. Your program runs locally.

```gleam
import gleam/io

pub fn main() {
  io.println("Round one")
}
```

Run `gleam run --target javascript` from the project folder.

### Expected output

```text
Round one
```

## Read the syntax

| In the program            | How to read it                                                                                                                                                              |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `import gleam/io`         | Bring in the standard library module for input and output. The slash is part of the module path.                                                                            |
| `pub fn main()`           | Declare a public function with no arguments. A function declared with just fn is private to its module.                                                                     |
| `{ }`                     | Enclose the function body. Its final expression supplies the return value. No explicit return keyword is required.                                                          |
| `io.println("Round one")` | The dot selects a function in io. The quoted text is a String. The call prints a line and returns Nil, the value used here when there is no further result to compute with. |

## Trace the example

The import names a module and the dot selects a function from it. The public function is visible to the runner. You can change the greeting without changing the module name. If Gleam cannot find the project, check that gleam.toml is in the working directory.

## Predict before you run

Replace the quoted title with the integer 1. Would a JavaScript target allow this just because JavaScript can print numbers?

<details>
<summary>Check the reasoning</summary>

Gleam checks the call before generating JavaScript. io.println expects a String. Import gleam/int and pass `int.to_string(1)` to make the conversion explicit. The target runtime does not decide what counts as well-typed Gleam.

</details>

Further reading in the [language documentation](https://tour.gleam.run/).

## Try a change

Add a second io.println call for Round two.

<details>
<summary>Compare your result</summary>

Put the second call on a new line inside main. You should see the two titles in order. If you see the generated greeting, check that you edited src/practice.gleam.

</details>
