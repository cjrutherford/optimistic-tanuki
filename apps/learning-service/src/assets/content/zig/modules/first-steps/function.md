# Give the calculation a contract

## Why this step matters

Imagine calculating free seats at three doors. If you write the subtraction three times, a policy change means finding three places to edit. A function lets you name the rule once and ask for its answer at any door.

Start reading at `main` even though `free` appears above it. The call `free(20, 8)` means “pause here and use the rule named free.” Pair each number with a name by position. The first number becomes seats and the second becomes taken. Those local names, called parameters, last for this call. The supplied numbers are called arguments. `return` sends the answer back to the place that asked. Imagine replacing the call with 12. Only the surrounding print instruction writes that number to the terminal.

Move subtraction into a function. Each argument has a type, and the type after the closing parenthesis describes the returned value. For this version, take care to pass at most as many reservations as seats.

## Trace the example

Think of each call as a new pair of local names. In free(20, 8), seats receives 20 and taken receives 8. The caller gets a number back and decides how to display it. Keeping printing outside the function lets you reuse the result in a later booking rule.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `main.zig`. Let’s Go grades the quiz below. Your program runs locally.

```zig
const std = @import("std");

fn free(seats: u16, taken: u16) u16 {
    return seats - taken;
}

pub fn main() void {
    std.debug.print("{d}\n", .{free(20, 8)});
}
```

Run `zig run main.zig` from the project folder.

### Expected output

```text
12
```

## Read the syntax

Read `fn free(seats: u16, taken: u16) u16` as a contract. The parentheses hold two name-and-type pairs. The type after them describes the one result. The body starts at the opening brace. `return` ends this call and sends a value back to the expression that called it.

The call `free(20, 8)` supplies values by position. Both arguments have the same type, so reversing them can still type-check. Names help a reader see the intended order. The compiler can check representation but cannot tell that an event has more attendees than seats.

## Try a change

Call free with 9 seats and 2 reservations. Predict the result before running.

<details>
<summary>Compare your result</summary>

You get 7. Reversing the arguments would put the result below zero, outside u16. The fourth lesson handles this case.

</details>
