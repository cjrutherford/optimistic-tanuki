# Write a typed helper

## Why this step matters

The packing station handles boxes of different sizes. We need one rule we can reuse for each order. A function definition is like a blank order form. A parameter is a named blank on that form. An argument is the actual value you supply when you use it.

Begin with main. In `units(6, 4)` the first number fills boxes and the second fills size. Move up to the definition of units and substitute those numbers. `-> Int` promises a whole-number answer. Read `return` as “send this result back to the line that asked.” Replace `units(6, 4)` in your head with that result. The surrounding print now has one number to display. You can use the same function from another calculation without displaying anything.

Keep reusable arithmetic separate from printing. Each parameter and the return value is an Int. The arrow describes what callers receive.

## Trace the example

A call binds boxes to 6 and size to 4. The expression produces 24 and return hands it back to main. Try storing the result in a second Int variable before printing it. This makes the boundary between a computation and its visible effect easy to inspect.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `main.mojo`. Let’s Go grades the quiz below. Your program runs locally.

```mojo
def units(boxes: Int, size: Int) -> Int:
    return boxes * size

def main():
    print(units(6, 4))
```

Run `mojo main.mojo` from the project folder.

### Expected output

```text
24
```

## Read the syntax

In `def units(boxes: Int, size: Int) -> Int:`, each parameter is a local name followed by its type. The arrow points to the result type. The final colon introduces the body. Read the whole signature as a function taking two integers and producing one integer.

The word return finishes the call. In `print(units(6, 4))`, the inner call produces 24 before the outer call prints it. Python uses similar annotations, but ordinary Python does not enforce them the same way as this compiled Mojo signature.

## Try a change

Print the difference between units(6, 4) and units(5, 4).

<details>
<summary>Compare your result</summary>

Subtract the second call from the first inside print. You get 4. A helper that only prints would leave nothing to subtract.

</details>
