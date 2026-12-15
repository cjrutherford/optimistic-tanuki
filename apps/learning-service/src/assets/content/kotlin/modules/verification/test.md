# Check a discount boundary

Specify a discount in whole cents. At 500 cents or more, subtract 50. A boundary check should distinguish strictly greater from greater than or equal. Use check to make a wrong result stop the program even without a testing framework.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `Main.kt`. Let’s Go grades the quiz below. Your program runs locally.

```kotlin
fun due(cents: Int): Int =
    if (cents >= 500) cents - 50 else cents

fun main() {
    for ((input, expected) in listOf(499 to 499, 500 to 450, 501 to 451)) {
        check(due(input) == expected) { "failed at $input" }
    }
    println("checks passed")
}
```

Run `kotlinc Main.kt -include-runtime -d lesson.jar && java -jar lesson.jar` from the project folder.

### Expected output

```text
checks passed
```

## Read the syntax

The if in the body of due is an expression. Both branches produce integers, so the result can be returned directly. In `499 to 499`, to is an infix function that creates a Pair. The loop unpacks the pair into input and expected.

In `check(condition) { ... }` the braces supply a function for building the message. Kotlin evaluates that message only when the condition fails. The double equals sign compares the computed and expected values. One equals sign would introduce or update a binding instead.

## Try a change

Change >= to >. Predict which row fails. Restore the condition and add 0 to 0.

<details>
<summary>Compare your result</summary>

Only the exact threshold changes. The message names 500. A pair far above and below the threshold would have missed this error.

</details>
