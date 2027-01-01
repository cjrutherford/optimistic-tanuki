export interface Principle {
  title: string;
  detail: string;
}

/**
 * Working principles. Keep them to practices the public repositories and
 * release notes show, and qualify anything that is not verified.
 */
export const PRINCIPLES: Principle[] = [
  {
    title: 'Before I write code',
    detail:
      'I work out what someone should be able to do and where the change belongs. If two apps share an API, I want to know what could break in the other one.',
  },
  {
    title: 'Splitting up the work',
    detail:
      'I pick a model based on the job and what it costs. If two tasks can run in parallel, I give each agent its own files to work on and a way to check the result.',
  },
  {
    title: 'Checking the result',
    detail:
      'Agents sometimes solve a much bigger problem than I asked them to. I read the changes, cut what we don’t need and try the feature myself. If I find a bug, I want a test that catches it next time.',
  },
];
