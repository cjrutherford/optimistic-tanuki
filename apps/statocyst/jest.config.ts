/// <reference types="jest" />

export default {
  displayName: 'statocyst',
  preset: '../../jest.preset.js',
  testEnvironment: 'node',
  transform: {
    '^.+\\.[tj]s$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.spec.json' }],
  },
  moduleFileExtensions: ['ts', 'js', 'html'],
  coverageDirectory: '../../coverage/apps/statocyst',
  testMatch: ['**/+(*.)+(spec).+(ts)'],
};
