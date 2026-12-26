/** @type {import('ts-jest').JestConfigWithTsJest} **/
export default {
  testEnvironment: './jest.environment.cjs',
  testMatch: ['**/src/**/*.test.ts'],
  // The source imports './x.js', as NodeNext asks; Jest has to find './x.ts'.
  moduleNameMapper: { '^(\\.{1,2}/.*)\\.js$': '$1' },
  transform: {
    // The package ships as ESM. Jest runs the tests as CommonJS.
    '^.+\\.ts$': [
      'ts-jest',
      {
        tsconfig: {
          target: 'ES2022',
          module: 'CommonJS',
          moduleResolution: 'Node10',
          strict: true,
          esModuleInterop: true,
        },
      },
    ],
  },
};
