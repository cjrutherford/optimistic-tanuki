# Convert a reading

A proc gives a calculation a name. The colon after the parameter list declares its return type. Nim returns the final expression. Use floating point numbers to keep fractional degrees.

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

## Try a change

Check freezing and boiling using 0.0 and 100.0.

<details>
<summary>Compare your result</summary>

The results are 32.0 and 212.0. If you get 0.0 at freezing, check that you added the offset after multiplying.

</details>
