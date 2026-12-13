# Separate the calculation from the label

## Make the units explain the rule

If two boxes each hold four jars, you could count four plus four. The star in `boxes * jars_per_box` means multiply. The underscores join several words into one name. Read the units aloud. Boxes times jars per box gives jars. Two names make it harder to mistake the number of boxes for the number of jars.

We will name the answer before displaying it. That gives us a place to stop and check the arithmetic. The same two steps in Python could read `total = boxes * jars_per_box` and `print(total)`.

## Run on your computer

Keep the setup from the opening lesson. Replace the contents of `main.mojo` with the complete program below and save it. Run the command again after every edit.

```mojo
def main():
    var boxes: Int = 2
    var jars_per_box: Int = 4
    var total: Int = boxes * jars_per_box
    print("Jars")
    print(total)
```

Run `mojo main.mojo` from the project folder.

## Predict before you run

Which instruction does the multiplication? Does displaying total cause the multiplication to run again?

<details>
<summary>Check the reasoning</summary>

The third indented line calculates and stores 8. The last line reads that stored answer.

</details>

### Expected output

```text
Jars
8
```

## Read the syntax

Start a paper record with boxes equal to 2 and jars_per_box equal to 4. On the third line replace the names on the right with those numbers. Multiply them, then write 8 beside total. The last two lines report the result. Writing the arithmetic inside quotes would turn it into a message.

There is no timing experiment here. Reading a short formula and following it by hand gives us a reference answer for checking larger versions later.

## Try a change

Put `boxes = 3` immediately before the first print. Then move that assignment above the total calculation.

<details>
<summary>Compare your result</summary>

The late edit still prints 8. The earlier edit prints 12. A stored number records the answer at the moment you calculated it. Recalculate when inputs change.

</details>
