# Hello World

## Why learn C++?

C++ lets you combine precise control of storage and object lifetime with reusable abstractions such as vectors, algorithms and smart pointers. Consider an application recording a large batch of readings. You may need to know when a buffer grows, whether a function copies it and what happens to the memory if a calculation fails.

A guiding idea is to make resource ownership part of an object. A vector owns its storage. When the vector’s lifetime ends, its destructor releases that storage. This is an example of RAII, the practice of tying resource acquisition and release to object lifetime. The benefit is predictable cleanup. The responsibility is keeping references valid as owners change or disappear.

## How this program runs

For this course the compiler targets C++17. First the preprocessor handles directives such as include. The compiler checks each source file with the declarations it can see and generates object code. A linker connects the objects and required libraries into a native executable. Starting it runs initialization and eventually calls main.

A compiler error about an unknown name means the declaration may be missing. A linker error about an undefined reference can mean a declaration was visible but the compiled definition was never linked. Identifying the stage saves time when a project grows beyond one file.

## Your First C++ Program

```cpp
#include <iostream>

int main() {
    std::cout << "Hello, World!" << std::endl;
    return 0;
}
```

## Read the syntax

| In the program        | How to read it                                                                                                                                                      |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `#include <iostream>` | Ask the preprocessor for the standard stream header. The angle brackets here identify a header. In a later vector declaration they enclose a type argument instead. |
| `int main()`          | The entry function takes no arguments in this version and returns an integer exit status to its environment.                                                        |
| `std::cout`           | The double colon looks up cout inside the standard library namespace std. The stream represents standard output.                                                    |
| `<<`                  | With a stream on the left this operator writes a value and yields the stream again. That is why several insertions can be chained.                                  |
| `std::endl`           | Write a newline and flush the stream. For a newline alone, use `'\n'`.                                                                                              |
| `return 0;`           | Finish successfully. The number is the exit status, separate from the text you displayed.                                                                           |

## Predict before you run

Replace the greeting with a different string and change the return value to 1. What will a person see, and what will a script waiting for the process see?

<details>
<summary>Check the reasoning</summary>

The person sees the new text. A script can separately observe a nonzero exit status and treat the command as unsuccessful. Printing "success" would not change that status. Restore zero for a successful run.

</details>

Further reading in the [language documentation](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines).

### Expected Output

```
Hello, World!
```

---

## Deep Dive: Understanding Each Component

### 1. `#include <iostream>`

The `#include` directive tells the **preprocessor** to copy the contents of a header file into your source code before compilation.

`iostream` stands for **Input/Output Stream** and provides:

- `std::cout` – standard output (console)
- `std::cin` – standard input (keyboard)
- `std::cerr` – standard error output

```cpp
#include <iostream>   // standard I/O
#include <string>     // std::string
#include <vector>     // std::vector
#include <algorithm>  // sort, find, etc.
```

**Angle brackets `<>` vs quotes `""`:**

- `<iostream>` – system/standard library headers
- `"myheader.h"` – your own project headers

### 2. `int main()`

Every C++ program has exactly one `main()` function — it's where execution starts.

```cpp
int main() {
    // code here
    return 0;  // 0 means success
}
```

**Return value convention:**

- `return 0` – success
- `return 1` (or any non-zero) – error/failure

You can also accept command-line arguments:

```cpp
int main(int argc, char* argv[]) {
    // argc = argument count
    // argv = array of argument strings
    return 0;
}
```

### 3. `std::cout << "Hello, World!" << std::endl`

`std::cout` is the **standard character output** object. The `<<` operator is the **stream insertion operator** — it sends data into the stream.

```cpp
std::cout << "Hello, World!" << std::endl;
//           ^ string literal    ^ newline + flush
```

**`std::endl` vs `"\n"`:**

|                | `std::endl` | `"\n"` |
| -------------- | ----------- | ------ |
| Adds newline   | ✅          | ✅     |
| Flushes buffer | ✅          | ❌     |
| Performance    | Slower      | Faster |

Prefer `"\n"` for performance unless you need an explicit flush.

```cpp
std::cout << "Line 1\n";
std::cout << "Line 2\n";
```

### 4. `using namespace std;`

You'll often see this in examples to avoid typing `std::` everywhere:

```cpp
using namespace std;
cout << "Hello!" << endl;  // no std:: needed
```

**Best practice:** Avoid `using namespace std;` in header files and large projects. It can cause name collisions. Use it sparingly in small programs or source files.

---

## Compiling Your Program

C++ is a **compiled** language. You must compile source code to an executable before running.

### Method 1: g++ (GCC)

```bash
g++ -o hello main.cpp    # compile
./hello                   # run
```

### Method 2: With C++17 standard

```bash
g++ -std=c++17 -o hello main.cpp
./hello
```

### Method 3: clang++

```bash
clang++ -std=c++17 -o hello main.cpp
./hello
```

### Method 4: CMake (for larger projects)

```cmake
cmake_minimum_required(VERSION 3.10)
project(Hello)
add_executable(hello main.cpp)
```

---

## Multiple Output Statements

```cpp
#include <iostream>

int main() {
    std::cout << "Name: Alice\n";
    std::cout << "Age: " << 30 << "\n";
    std::cout << "Score: " << 98.5 << "\n";
    return 0;
}
```

Output:

```
Name: Alice
Age: 30
Score: 98.5
```

---

## Common Errors

### Error 1: Missing semicolon

```
error: expected ';' after expression
```

Every statement in C++ ends with a semicolon `;`.

### Error 2: Missing `#include`

```
error: 'cout' was not declared in this scope
```

Add `#include <iostream>` at the top.

### Error 3: Missing `main` function

```
error: undefined reference to 'main'
```

Every executable must have a `main()` function.

---

## Key Takeaways

1. `#include <iostream>` brings in standard I/O functionality
2. `int main()` is the program entry point
3. `std::cout <<` outputs to the console
4. Use `"\n"` for newlines (faster than `std::endl`)
5. Compile with `g++ -std=c++17 -o program main.cpp`

---

## Next Steps

- **Variables & Types** – Learn how to store and manipulate data
- **Functions** – Organize code into reusable blocks
- **Challenge:** Write a program that prints your name and favorite programming language!

---

> **Pro Tip:** Always compile with `-Wall -Wextra` to enable extra warnings: `g++ -std=c++17 -Wall -Wextra -o hello main.cpp`
