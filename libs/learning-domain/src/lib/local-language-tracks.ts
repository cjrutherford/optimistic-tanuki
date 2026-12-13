import { ProgramTrack } from './learning-domain';

// Local toolchains have no runner manifest. The quiz is the graded activity.
const courses = [
  {
    language: 'zig',
    name: 'Zig',
    outcome:
      'Build a capacity checker using typed integers, slices and explicit error handling.',
    lessons: [
      {
        slug: 'capacity',
        title: 'Count open seats',
        prompt: 'Which declaration allows the count to change?',
        choices: [
          'const taken: u16 = 5;',
          'var taken: u16 = 5;',
          'const taken = 5;',
        ],
        key: 1,
      },
      {
        slug: 'function',
        title: 'Give the calculation a contract',
        prompt: 'What does the final u16 in the function signature describe?',
        choices: [
          'The result type',
          'The number of inputs',
          'The largest allowed seat count',
        ],
        key: 0,
      },
      {
        slug: 'slice',
        title: 'Add group reservations',
        prompt:
          'What happens to the slice when a fourth group of 2 is added to the array before the call?',
        choices: [
          'It still has length three',
          'The function needs a new parameter type',
          'It includes all four values',
        ],
        key: 2,
      },
      {
        slug: 'errors',
        title: 'Reject overbooking',
        prompt: 'Why check the count before subtracting?',
        choices: [
          'A negative difference cannot fit in u16',
          'catch always runs after subtraction',
          'An error automatically fixes the count',
        ],
        key: 0,
      },
      {
        slug: 'door',
        title: 'Project · Decide which groups fit',
        prompt: 'With 10 places, what remains after groups of 11, 2 and 6?',
        choices: ['0', '2', '10'],
        key: 1,
      },
    ],
  },
  {
    language: 'nim',
    name: 'Nim',
    outcome:
      'Write a temperature report using procedures, sequences and optional values.',
    lessons: [
      {
        slug: 'reading',
        title: 'Print a temperature',
        prompt: 'What does echo 5, " C" display?',
        choices: ['5, C', '"5 C"', '5 C'],
        key: 2,
      },
      {
        slug: 'convert',
        title: 'Convert a reading',
        prompt: 'What is the type of fahrenheit(5.0)?',
        choices: ['int', 'float', 'string'],
        key: 1,
      },
      {
        slug: 'sequence',
        title: 'Collect warm days',
        prompt: 'Which condition keeps 20 as well as higher values?',
        choices: ['day >= 20', 'day > 20', 'day == 20'],
        key: 0,
      },
      {
        slug: 'missing',
        title: 'Distinguish a missing reading from zero',
        prompt: 'Which value means no reading was recorded?',
        choices: ['some(0)', 'none(int)', 'some(-1)'],
        key: 1,
      },
      {
        slug: 'summary',
        title: 'Project · Summarize a week',
        prompt: 'What is the divisor for four days with one missing reading?',
        choices: ['4', '1', '3'],
        key: 2,
      },
    ],
  },
  {
    language: 'mojo',
    name: 'Mojo with Python',
    outcome:
      'Call Python modules from Mojo and combine a typed calculation with Python statistics.',
    lessons: [
      {
        slug: 'main',
        title: 'Compare two entry points',
        prompt: 'Where does execution start in this Mojo example?',
        choices: [
          'Inside main',
          'On the first import only',
          'At the last print in the file',
        ],
        key: 0,
      },
      {
        slug: 'typed',
        title: 'Write a typed helper',
        prompt: 'What does units(2, 9) return?',
        choices: ['11', 'Nothing', '18'],
        key: 2,
      },
      {
        slug: 'import',
        title: 'Call the Python standard library',
        prompt: 'Which call loads the Python math module?',
        choices: [
          'Python.isqrt("math")',
          'Python.import_module("math")',
          'math.import_module(81)',
        ],
        key: 1,
      },
      {
        slug: 'values',
        title: 'Move values across the boundary',
        prompt: 'Which value is the median of 4, 20 and 7?',
        choices: ['20', '4', '7'],
        key: 2,
      },
      {
        slug: 'report',
        title: 'Project · Compare shipment sizes',
        prompt:
          'Which change affects the aggregation while leaving shipment totals intact?',
        choices: [
          'Replace median with mean',
          'Double the box size',
          'Remove the last shipment',
        ],
        key: 0,
      },
    ],
  },
  {
    language: 'kotlin',
    name: 'Kotlin',
    outcome:
      'Create a shopping list summary using nullable values, data classes and collection operations.',
    lessons: [
      {
        slug: 'main',
        title: 'Label an item',
        prompt: 'Which keyword allows reassignment?',
        choices: ['val', 'var', 'fun'],
        key: 1,
      },
      {
        slug: 'subtotal',
        title: 'Calculate a line total',
        prompt: 'What does subtotal(75, 4) return?',
        choices: ['300', '79', '75'],
        key: 0,
      },
      {
        slug: 'nullable',
        title: 'Handle a missing quantity',
        prompt: 'Which input uses the fallback?',
        choices: ['"0"', '"12"', '"two"'],
        key: 2,
      },
      {
        slug: 'items',
        title: 'Group fields with a data class',
        prompt: 'Which operation builds a list of names from the items?',
        choices: [
          'map { it.name }',
          'filter { it.count > 0 }',
          'sumOf { it.count }',
        ],
        key: 0,
      },
      {
        slug: 'receipt',
        title: 'Project · Total a basket',
        prompt: 'What is the total when all quantities are zero?',
        choices: ['A null result', '0 cents', 'The sum of the prices'],
        key: 1,
      },
    ],
  },
  {
    language: 'gleam',
    name: 'Gleam',
    outcome:
      'Process scores using pipelines, lists, pattern matching and Result.',
    lessons: [
      {
        slug: 'main',
        title: 'Print the scoreboard title',
        prompt: 'Which module provides println?',
        choices: ['gleam/list', 'practice/test', 'gleam/io'],
        key: 2,
      },
      {
        slug: 'pipe',
        title: 'Pass a score through a pipeline',
        prompt: 'What goes into int.to_string after a single bonus on 4?',
        choices: ['4', '6', '"4"'],
        key: 1,
      },
      {
        slug: 'filter',
        title: 'Keep qualifying scores',
        prompt: 'How many qualify from [5, 5, 4] using >= 5?',
        choices: ['2', '1', '3'],
        key: 0,
      },
      {
        slug: 'result',
        title: 'Parse a score safely',
        prompt: 'What happens if you omit the Error branch?',
        choices: [
          'The value becomes zero',
          'The compiler reports a missing case',
          'The input is ignored automatically',
        ],
        key: 1,
      },
      {
        slug: 'round',
        title: 'Project · Score a round',
        prompt: 'What does an empty list produce with this fold?',
        choices: ['An error', 'The last score', 'The initial total of 0'],
        key: 2,
      },
    ],
  },
];

export const localLanguageTracks: ProgramTrack[] = courses.map(
  ({ language, name, outcome, lessons }): ProgramTrack => {
    const id = `${language}-foundations`;
    const offeringId = `${id}-100-core`;
    const lessonId = (slug: string) => `${id}-${slug}`;
    const modules = [
      {
        slug: 'first-steps',
        title: 'First steps',
        entries: lessons.slice(0, 2),
      },
      {
        slug: 'practice',
        title: 'Practice and project',
        entries: lessons.slice(2),
      },
    ];
    return {
      id,
      displayName: name,
      subjectIds: ['programming'],
      supportedLanguageIds: [language],
      contentCollection: language,
      focuses: [
        { id: `${id}-focus`, displayName: name, subjectIds: ['programming'] },
      ],
      offerings: [
        {
          id: offeringId,
          type: 'course',
          displayName: name,
          description: `${outcome} Run examples on your computer and take graded quizzes here.`,
          audience:
            'Beginning programmers with a computer and permission to install a local toolchain.',
          outcome,
          subjectId: 'programming',
          level: 100,
          credits: 1,
          outcomeTags: ['foundations', language, 'local-practice'],
          status: 'published',
          modules: modules.map((module) => ({
            id: `${id}-${module.slug}`,
            title: module.title,
            lessons: module.entries.map(({ title, slug }) => ({
              id: lessonId(slug),
              title,
              slug,
              content: [
                {
                  format: 'file-variant',
                  sourcePath: `src/content/modules/${module.slug}/${slug}.md`,
                },
              ],
            })),
          })),
          activities: lessons.map(({ slug, prompt, choices, key }) => ({
            type: 'quiz.mcq',
            id: `${lessonId(slug)}-quiz`,
            lessonId: lessonId(slug),
            prompt,
            options: choices.map((text, index) => ({
              id: String(index + 1),
              text,
            })),
            correctOptionIds: [String(key + 1)],
          })),
        },
      ],
      requirements: {
        id: `${id}-requirements`,
        operator: 'AND',
        children: [{ kind: 'offering', offeringId }],
      },
    };
  }
);
