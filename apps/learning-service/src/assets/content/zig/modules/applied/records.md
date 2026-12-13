# Model a room as a value

A reservation changes a room, but a quote should leave it alone. A struct groups the seat count with its methods. A parameter of type Room receives a value. A parameter of type \*Room lets a method write through a pointer to the caller’s room. Compare the two calls below.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `main.zig`. Let’s Go grades the quiz below. Your program runs locally.

```zig
const std = @import("std");

const Room = struct {
    left: u16,

    fn book(self: *Room, count: u16) void {
        self.left -= count;
    }
};

pub fn main() void {
    const hall = Room{ .left = 12 };
    var copy = hall;
    copy.book(4);
    std.debug.print("{d} {d}\n", .{ hall.left, copy.left });
}
```

Run `zig run main.zig` from the project folder.

### Expected output

```text
12 8
```

## Read the syntax

The declaration `const Room = struct { ... };` binds a type to a name. A comma ends the field declaration. The semicolon after the closing brace ends the outer binding. In `Room{ .left = 12 }`, the dot identifies a field being initialized.

In `self: *Room`, the star belongs to the type and means pointer to Room. Zig passes the receiver to the first parameter of a method call. Here `copy.book(4)` works like `Room.book(&copy, 4)`. Field access through self follows the pointer automatically. This is why changing self.left changes copy.

## Try a change

Book three more seats on the copy. Then change hall to var and book three on hall instead. Record both pairs.

<details>
<summary>Compare your result</summary>

Booking twice on copy produces 12 5. Booking three on hall after the original copy booking produces 9 8. If the compiler says a variable is never mutated, keep the untouched binding const. This example assumes each booking fits.

</details>
