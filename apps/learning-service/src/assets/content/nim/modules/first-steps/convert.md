# Convert a reading

## Why this step matters

A visitor asks for Fahrenheit every morning. You could repeat the formula beside each measurement, or give the instruction “convert to Fahrenheit” a precise meaning once. The word `proc` introduces a procedure, a reusable group of instructions. Defining it puts the rule on file. Calling it asks for an answer.

Start with `fahrenheit(20.0)` on the last line. The parentheses hand 20.0 to the procedure. Inside it the temporary name `c` now stands for 20.0. The first `float` says that the input can have a fractional part. The second says the answer can too. The equals sign introduces the instructions. Multiply by 1.8 first, then add 32. The last expression gives its value back to echo. Try tracing where the result would go if you used the call twice.

A proc gives a calculation a name. The colon after the parameter list declares its return type. Nim returns the final expression. Use floating point numbers to keep fractional degrees.

## Trace the example

For 20 degrees, multiplication gives 36 and the offset raises that to 68. The indentation tells Nim which expression belongs to the procedure. An echo at the left edge runs when the module starts, while one inside the procedure runs for every call.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `main.nim`. Let’s Go grades the quiz below. Your program runs locally.

```nim
proc fahrenheit(c: float): float =
  c * 1.8 + 32.0

echo fahrenheit(20.0)
```

Run `nim c -r --hints:off main.nim` from the project folder.

### Expected output

```text
68.0
```

## Read the syntax

In `proc fahrenheit(c: float): float =`, proc introduces a named procedure. The first colon annotates c. The second names the result type. The equals sign begins the definition, and the indented expression forms its body. A line back at the original indentation is outside the procedure.

Writing `result = c * 1.8 + 32.0` would explicitly assign Nim’s implicit result variable. The expression form is convenient for a short calculation. A named result becomes useful when several branches build it up over time.

## Try a change

Check freezing and boiling using 0.0 and 100.0.

<details>
<summary>Compare your result</summary>

The results are 32.0 and 212.0. If you get 0.0 at freezing, check that you added the offset after multiplying.

</details>
