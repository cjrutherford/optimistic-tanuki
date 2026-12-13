# Choose a name and a kind of value

## What is in a box count?

A label reading “three” makes sense to a person. To count items we need a number the computer can multiply. `var boxes: Int = 3` says “make a place named boxes for a whole number and start it at three.” The name explains the meaning to a person. The type `Int` explains the kind of value to the compiler.

In Python you can write `boxes = 3`. Python knows the value is a whole number when it runs that line. A later `boxes = "three"` can make the same name refer to text. Our Mojo declaration lets the compiler check in advance that later assignments to boxes respect the choice of Int.

## Run on your computer

Keep the setup from the opening lesson. Replace the contents of `main.mojo` with the complete program below and save it. Run the command again after every edit.

```mojo
def main():
    var boxes: Int = 3
    print("boxes")
    print(boxes)
```

Run `mojo main.mojo` from the project folder.

## Predict before you run

If you change 3 to 6, will both lines change?

<details>
<summary>Check the reasoning</summary>

The first line is fixed wording. Only the second looks up the count.

</details>

### Expected output

```text
boxes
3
```

## Read the syntax

Read the two colons differently. After main’s parentheses a colon begins a group. After boxes it introduces a type. The capital I matters in Int. The equals sign supplies the initial value. The first print receives five letters in quotes. The second receives the value stored under the unquoted name.

The name boxes is ours to choose. Replacing it consistently with crates would leave the calculation unchanged. Changing only the declaration would leave the second print looking for a name that no longer exists.

## Try a change

Insert `boxes = 5` just before the last print. Then try `boxes = "five"` in its place.

<details>
<summary>Compare your result</summary>

Five written as a number works and the last line displays 5. The quoted word cannot be assigned to this Int. Check the type where boxes was introduced when an assignment fails.

</details>
