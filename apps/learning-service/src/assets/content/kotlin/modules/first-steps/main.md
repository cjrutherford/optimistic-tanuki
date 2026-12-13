# Label an item

Use val for a binding that stays fixed. Kotlin infers the type of each value. Inside a string, a dollar sign followed by a name inserts its value.

## Run on your computer

Install a JDK and the [Kotlin command-line compiler](https://kotlinlang.org/docs/command-line.html). Check `java -version` and `kotlinc -version`. These examples use Kotlin/JVM 2.1.10. In a new folder compile the file before each run. The second command runs the jar only after compilation succeeds.

Save this as `Main.kt`. Let’s Go grades the quiz below. Your program runs locally.

```kotlin
fun main() {
    val name = "tea"
    val count = 3
    println("$name x$count")
}
```

Run `kotlinc Main.kt -include-runtime -d lesson.jar && java -jar lesson.jar` from the project folder.

### Expected output

```text
tea x3
```

## Try a change

Change the quantity to 4 and rerun both commands.

<details>
<summary>Compare your result</summary>

The result is tea x4. If it still says 3 you probably ran the previous jar without recompiling.

</details>
