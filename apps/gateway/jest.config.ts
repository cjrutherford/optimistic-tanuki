export default {
  displayName: 'gateway',
  roots: ['<rootDir>', '<rootDir>/../../tools/gateway-contracts'],
  preset: '../../jest.preset.js',
  testEnvironment: 'node',
  transform: {
    '^.+\\.[tj]s$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.spec.json' }],
  },
  moduleFileExtensions: ['ts', 'js', 'html'],
  coverageDirectory: '../../coverage/apps/gateway',
  coverageReporters: ['text-summary', 'text', 'json', 'lcov', 'clover'],
};
