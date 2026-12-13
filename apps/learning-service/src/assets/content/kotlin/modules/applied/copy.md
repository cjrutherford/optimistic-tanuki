# Update an item without losing the original

A basket preview should leave the original available for comparison. Kotlin generates copy for data classes. Naming just one argument keeps the other constructor properties unchanged. Here both fields are immutable, so sharing their values is safe.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `Main.kt`. Let’s Go grades the quiz below. Your program runs locally.

```kotlin
data class Line(val cents: Int, val count: Int)

fun main() {
    val original = Line(80, 2)
    val preview = original.copy(count = 5)
    println(original.cents * original.count)
    println(preview.cents * preview.count)
}
```

Run `kotlinc Main.kt -include-runtime -d lesson.jar && java -jar lesson.jar` from the project folder.

### Expected output

```text
160
400
```

## Read the syntax

The expression `original.copy(count = 5)` calls a generated method with a named argument. The equals sign labels that argument. It does not assign to the property on the original. Unspecified constructor properties come from the receiver.

A val prevents assigning a different object to a name. It does not make every object reachable from that name immutable. A generated copy shares references to nested objects. This example uses only integer fields so the two quantities can be reasoned about independently.

## Try a change

Change the preview price to 70 as well. What would happen if you called copy and ignored its return value?

<details>
<summary>Compare your result</summary>

Use original.copy(cents = 70, count = 5) to get 350. Discarding that result leaves only the original line. A nested mutable list would still be shared unless you copied it separately.

</details>
