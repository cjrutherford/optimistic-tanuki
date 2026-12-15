# Check an order before you count it

## A whole number can still be a bad order

A customer types a minus sign by mistake. The value `-2` is a valid whole number for Int. Packing minus two boxes makes no sense. A type checks one property of a value. We supply the rule for this particular job.

Read `if boxes < 0:` as “if the count is less than zero, do the following.” Indent one level further to show which action depends on the answer. `else:` lines up with if and covers every other count. Python uses this same shape for a choice.

## Run on your computer

Keep the setup from the opening lesson. Replace the contents of `main.mojo` with the complete program below and save it. Run the command again after every edit.

```mojo
def main():
    var boxes: Int = -2
    if boxes < 0:
        print("Check count")
    else:
        print(boxes * 4)
    print("Done")
```

Run `mojo main.mojo` from the project folder.

## Predict before you run

Will you see minus eight? Will you see Done even if the order is rejected?

<details>
<summary>Check the reasoning</summary>

The warning path skips the multiplication. Both paths meet at the final print.

</details>

### Expected output

```text
Check count
Done
```

## Read the syntax

Follow the left margin like a map. Four spaces put the question inside main. Eight spaces put a message inside a particular answer. A negative count takes the first path and skips the multiplication. Returning to four spaces puts Done after the entire choice.

Separating the two paths is useful when reading an unfamiliar program. You can first ask what happens to a bad order, then trace a good order independently.

## Try a change

Try zero and then three. If empty orders must also be rejected, change `<` to `<=`, meaning less than or equal to.

<details>
<summary>Compare your result</summary>

Originally zero prints 0 and three prints 12. Both finish with Done. The new rule sends zero to Check count. You can now focus on the arithmetic in the packing project while remembering which inputs it assumes.

</details>
