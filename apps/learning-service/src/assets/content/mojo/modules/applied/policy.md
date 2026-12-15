# Separate bad counts from empty boxes

A missing shipment can be represented by zero boxes. A negative count is a data error. Put the policy in one function and test the boundary before multiplying. This example deliberately returns a flag so the caller can decide how to report bad data.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `main.mojo`. Let’s Go grades the quiz below. Your program runs locally.

```mojo
def valid(boxes: Int, size: Int) -> Bool:
    return boxes >= 0 and size > 0

def main():
    for boxes in range(-1, 2):
        if valid(boxes, 6):
            print(boxes * 6)
        else:
            print("invalid")
```

Run `mojo main.mojo` from the project folder.

### Expected output

```text
invalid
0
6
```

## Read the syntax

The arrow in `-> Bool` promises a truth value. The expression `boxes >= 0 and size > 0` joins two comparisons. The second comparison is needed only when the first succeeds. A single equals sign would be assignment, while the equals sign inside >= includes the boundary.

A colon and an extra indentation level put code inside the if branch. The matching else is aligned with if. A flag separates the decision from the response. Another caller could count a rejection instead of printing it.

## Try a change

Change the size to zero at the call site. How many calculations should run?

<details>
<summary>Compare your result</summary>

All three entries are invalid. The guard stops each multiplication. Keep the size in one variable if you edit both the condition and calculation frequently.

</details>
