const { TestEnvironment } = require('jest-environment-node');

// Jest runs the tests in their own context, with their own `Error`. The errors
// of node:fs come from outside it, so `err instanceof Error` is false there,
// unlike in a real Node process. Storage relies on that check to read ENOENT.
module.exports = class extends TestEnvironment {
  async setup() {
    await super.setup();
    this.global.Error = Error;
  }
};
