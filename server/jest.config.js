module.exports = {
  testEnvironment: 'node',
  testMatch: ['**/tests/**/*.test.[jt]s'],
  transform: { '^.+\\.ts$': 'ts-jest' },
  moduleDirectories: ['node_modules', 'src'],
  // the first run downloads the in-memory MongoDB binary
  testTimeout: 30000,
  // `npm run test:coverage` measures the application code, not tests or scripts
  collectCoverageFrom: ['controllers/**/*.js', 'helpers/**/*.js', 'middleware/**/*.js', 'routes/**/*.js', 'app.js'],
  coverageReporters: ['text-summary', 'text', 'lcov'],
};
