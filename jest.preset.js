const nxPreset = require('@nx/jest/preset').default;

module.exports = {
  ...nxPreset,
  // Chat UI uses marked transitively across Angular apps. Its published UMD
  // build lets CommonJS Jest consumers exercise the real parser without each
  // app needing an exception for pnpm's nested ESM dependency path.
  moduleNameMapper: {
    ...nxPreset.moduleNameMapper,
    '^marked$': require
      .resolve('marked')
      .replace(/marked\.esm\.js$/, 'marked.umd.js'),
  },
};
