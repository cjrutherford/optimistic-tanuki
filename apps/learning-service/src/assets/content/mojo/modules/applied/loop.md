# Accumulate counts in Mojo

Use a typed accumulator to combine shipments before handing a result to Python. range(1, 4) visits 1, 2 and 3. Each pass represents a shipment containing that many boxes of six units. Trace the running total before executing the loop.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `main.mojo`. Let’s Go grades the quiz below. Your program runs locally.

```mojo
def main():
    var total: Int = 0
    for boxes in range(1, 4):
        total += boxes * 6
        print(total)
```

Run `mojo main.mojo` from the project folder.

### Expected output

```text
6
18
36
```

## Read the syntax

In `for boxes in range(1, 4):` the start is included and the stop is excluded. The loop binds boxes to a new iteration value each time. The accumulator is declared outside the loop so it survives between iterations.

`total += boxes * 6` first evaluates the product and then adds it into the stored total. Indentation decides whether print is part of the loop. Moving an output operation outside a repeated computation can change both what you see and how much work the program performs.

## Try a change

Include a fourth shipment and print only the final total. Then try an empty range.

<details>
<summary>Compare your result</summary>

Use range(1, 5) and move print one indentation level left. The result is 60. With range(1, 1) the loop has no iterations and the initial 0 survives.

</details>
