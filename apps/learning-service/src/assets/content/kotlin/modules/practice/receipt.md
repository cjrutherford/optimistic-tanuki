# Project · Total a basket

Combine the previous steps. Ignore nonpositive quantities, then use sumOf to add each line total. Try tracing the list before you run it.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `Main.kt`. Let’s Go grades the quiz below. Your program runs locally.

```kotlin
data class Item(val cents: Int, val count: Int)

fun main() {
    val basket = listOf(Item(125, 3), Item(200, 2), Item(80, -1))
    val total = basket.filter { it.count > 0 }
        .sumOf { it.cents * it.count }
    println("$total cents")
}
```

Run `kotlinc Main.kt -include-runtime -d lesson.jar && java -jar lesson.jar` from the project folder.

### Expected output

```text
775 cents
```

## Try a change

Add a line for 50 cents with quantity "two". Use toIntOrNull and default to zero. Then replace "two" with "2".

<details>
<summary>Compare your result</summary>

Item(50, "two".toIntOrNull() ?: 0) leaves 775 cents. Valid input adds 100 for a total of 875 cents.

</details>
