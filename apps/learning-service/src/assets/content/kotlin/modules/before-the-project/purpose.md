# Why Kotlin asks what could go wrong

## Why learn Kotlin?

A shop prints a receipt. One customer buys tea without giving a name. Another orders zero cups by mistake. A third buys three. If all three situations look the same in the program, someone will eventually print a strange receipt. What should the language help us notice before the shop opens?

Kotlin aims to make everyday code short enough to read while keeping important decisions visible. A fixed price can have a name that you cannot accidentally reassign. A customer name that might be missing can carry a question mark in its type. The compiler can then ask you to deal with that possibility before you use the name. This is one way a language can help prevent a program from stopping unexpectedly.

There is a practical reason for Kotlin’s shape too. Many applications already use Java. Kotlin can work with those libraries on the Java Virtual Machine, so a team can add one part at a time. You gain a large collection of existing tools and take on the setup of that environment. We will start with a receipt you can check by eye. See the [Kotlin FAQ](https://kotlinlang.org/docs/faq.html) for its design goals.

## How this program runs

A program is a set of instructions. The text you write is called source code. The rules for writing it are called syntax. Think of the difference between putting a question mark at the end of a sentence and understanding the question. A computer needs the punctuation to make sense before it can carry out your request.

We use the Java Virtual Machine, or JVM. Think of it as a program that knows how to carry out a particular set of instructions. The Kotlin compiler checks your text and produces those instructions, called bytecode. Our command packages them with Kotlin support code in a file ending in .jar. Java opens the package and starts main. After an edit you need a newly compiled package to see the new result.

You can work through this page on paper. Cover the expected output, follow the instructions with your finger and write down what you think will appear. The quiz checks your reasoning. Running the example is a separate experiment on your computer.

## Read the syntax

Imagine handing the cashier a short checklist titled main. A function is a named set of instructions like that checklist. This one has a single task.

| Look for         | Say it in everyday words                                                                                                                              |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `fun main()`     | fun begins a function. main names the starting function. The empty parentheses say it needs no inputs.                                                |
| `{ }`            | The opening brace begins the checklist. The matching closing brace ends it. Indenting the contents shows the grouping to a reader.                    |
| `println("Tea")` | Read println as print line. Parentheses hold the value to show. The double quotes mark a piece of text. The cursor moves to the next line afterwards. |

## Print a one-item receipt

For now, the terminal stands in for the receipt printer. Keep the capital T in Tea and the lowercase letters in println. The last two letters of println are a lowercase L and an N, short for line.

## Run on your computer

A terminal is a window where you type commands and press Enter. Commands act in the folder the terminal currently has open. Start in an empty folder you can find again. A text editor is where you write the program. Keep the terminal and editor side by side.

Install a JDK and the [Kotlin command-line compiler](https://kotlinlang.org/docs/command-line.html). Check `java -version` and `kotlinc -version`. These examples use Kotlin/JVM 2.1.10. In a new folder compile the file before each run. The second command runs the jar only after compilation succeeds.

Create `Main.kt` in your editor. Use the exact spelling, including the ending after the dot. Copy only the program into the file and save it as plain text. The command goes in the terminal. The expected output is what you look for afterwards.

If the terminal says a command is missing, check the installation in that terminal. If it cannot find the file, compare the open folder and filename with the ones above. If it points to a line of code, start with the first message and check the punctuation on that line and the one above it.

```kotlin
fun main() {
    println("Tea")
}
```

Run `kotlinc Main.kt -include-runtime -d lesson.jar && java -jar lesson.jar` from the project folder.

## Predict before you run

Which word reaches the receipt? If the closing quote is missing, will the new receipt run?

<details>
<summary>Check the reasoning</summary>

Tea reaches the receipt. A missing quote leaves the text unfinished. Compilation fails and the joined command stops before running Java.

</details>

### Expected output

```text
Tea
```

## Follow the message

Read the command in two parts. `kotlinc` runs the compiler. `-include-runtime` includes Kotlin support code and `-d` names the destination. The joining mark `&&` tells this terminal to go on only if compilation worked. The second part, `java -jar lesson.jar`, runs the package. In a terminal without && support, run the two parts on separate lines after the first succeeds.

Once main starts, the message reaches the screen. The braces, parentheses and quotes helped the compiler find it. The customer sees only the three letters.

## Try a change

Add `println("Thank you")` inside the braces on the next line. Replace the first println with `print` and run again.

<details>
<summary>Compare your result</summary>

Initially each message has its own line. The second run gives `TeaThank you` because print leaves the cursor immediately after Tea. Restore println for a two-line receipt.

</details>
