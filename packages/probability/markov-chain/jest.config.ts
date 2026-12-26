import type { Config } from 'jest';

const config: Config = {
  collectCoverage: true,
  coverageDirectory: 'coverage',
  coverageProvider: 'v8',
  transform: {
    '^.+\\.ts$': 'ts-jest',
    // fast-check and pure-rand are ES modules only, and jest loads these tests as CommonJS.
    // dist/ must stay out of this: dist-test/ checks the format it was built in.
    '[/\\\\]node_modules[/\\\\](fast-check|pure-rand)[/\\\\].+\\.js$': [
      'ts-jest',
      { tsconfig: { allowJs: true, module: 'commonjs', target: 'es2022', isolatedModules: true } },
    ],
  },
  transformIgnorePatterns: ['/node_modules/(?!(fast-check|pure-rand)/)'],
};

export default config;
