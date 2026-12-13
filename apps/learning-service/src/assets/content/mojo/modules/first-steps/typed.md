# Write a typed helper

Keep reusable arithmetic separate from printing. Each parameter and the return value is an Int. The arrow describes what callers receive.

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

## Try a change

Print the difference between units(6, 4) and units(5, 4).

<details>
<summary>Compare your result</summary>

Subtract the second call from the first inside print. You get 4. A helper that only prints would leave nothing to subtract.

</details>
