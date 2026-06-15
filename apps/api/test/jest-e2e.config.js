/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  rootDir: '..',
  testMatch: ['<rootDir>/test/**/*.e2e-spec.ts'],
  transform: {
    '^.+\\.ts$': [
      'ts-jest',
      {
        tsconfig: {
          isolatedModules: true,
          types: ['node', 'jest']
        }
      }
    ]
  },
  moduleNameMapper: {
    '^@group-expense/domain$': '<rootDir>/../../packages/domain/src'
  }
};
