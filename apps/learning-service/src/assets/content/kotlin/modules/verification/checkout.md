# Independent project · Validate a checkout

Each item costs 125 cents. Accept a list of quantity strings, count malformed and negative entries, and apply a single 50-cent discount if the combined subtotal reaches 500. Use small quantities here. Print the rejected count and amount due.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `Main.kt`. Let’s Go grades the quiz below. Your program runs locally.

<details>
<summary>Show a reference implementation</summary>

```kotlin
fun checkout(raw: List<String>): Pair<Int, Int> {
    var rejected = 0
    var subtotal = 0
    for (text in raw) {
        val count = text.toIntOrNull()
        if (count == null || count < 0) rejected++
        else subtotal += count * 125
    }
    val due = if (subtotal >= 500) subtotal - 50 else subtotal
    return rejected to due
}

fun main() {
    val (bad, due) = checkout(listOf("2", "x", "-1", "2"))
    println("$bad rejected, $due cents")
}
```

Run `kotlinc Main.kt -include-runtime -d lesson.jar && java -jar lesson.jar` from the project folder.

### Expected output

```text
2 rejected, 450 cents
```

</details>

## Read the syntax

In `List<String>` the angle brackets specify which elements the list contains. The return type `Pair<Int, Int>` describes two integers in order. The line `val (bad, due) = ...` gives each a useful name. Reversing them can compile because both have the same type.

The operator `||` tests the right side only when the left side is false. If count is null, evaluation stops before the numeric comparison. In the else branch Kotlin knows this local val contains an integer. `rejected++` adds one to the mutable counter.

## Try a change

Check an empty list, a single zero and two quantities of 4. Add checks inside main so all three cases must pass.

<details>
<summary>Compare your result</summary>

The first two each return 0 to 0. Two fours give 0 to 950. A discount per line would have charged 900. Use check(checkout(emptyList()) == (0 to 0)) for the first case.

</details>
