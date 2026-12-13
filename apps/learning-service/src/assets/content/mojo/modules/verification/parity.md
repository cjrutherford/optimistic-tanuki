# Cross-check a calculation with Python

A second implementation can expose an indexing mistake. Build a list of square numbers in Mojo and compare the total to the Python built-in sum. This checks the accumulation step. It cannot detect a shared mistake in the numbers you generated.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `main.mojo`. Let’s Go grades the quiz below. Your program runs locally.

```mojo
from std.python import Python

def main() raises:
    var builtins = Python.import_module("builtins")
    var values = Python.list()
    var total: Int = 0
    for n in range(1, 4):
        values.append(n * n)
        total += n * n
    print(total)
    print(builtins.sum(values))
```

Run `mojo main.mojo` from the project folder.

### Expected output

```text
14
14
```

## Read the syntax

The declaration `var total: Int = 0` gives Mojo a fixed integer accumulator. The variable values holds a Python list. Both are updated inside one loop. `builtins.sum(values)` selects the Python sum function explicitly, avoiding uncertainty about which implementation ran.

The expression n times n is written twice. Store it once in a local variable to reduce duplication, then ask which errors both totals would share. A separately calculated example on paper gives you a check independent of either implementation.

## Try a change

Change only the Mojo total to add n. Restore it and then shorten the range by one. Which fault does the comparison miss?

<details>
<summary>Compare your result</summary>

The first edit prints 6 and 14. The shorter range prints 5 twice. Keep an independent expected value of 14 for the original case so an agreement on bad input cannot pass.

</details>
