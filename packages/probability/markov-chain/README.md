# TEXT-MARKOV-CHAIN 🧙‍♂️

This npm library, `text-markov-chain`, empowers you to generate creative and random text using Markov chains. Markov chains model the probability of one word following another, resulting in text that often has a surprisingly similar coherence to the original source material.

## Features

- 🎲 **Text Generation**: Generate random text based on probability distributions from source text
- 📊 **Transition Matrix**: Build and analyze word transition probabilities
- 🔧 **Flexible API**: Easy-to-use classes and utility functions
- 📦 **TypeScript Support**: Full TypeScript definitions included
- ✅ **Well Tested**: Comprehensive test coverage with edge cases

## Installation

> **Not published to npm.** `text-markov-chain` has no release on the npm
> registry (`npm view text-markov-chain` returns 404). Install from a git
> checkout or a local tarball if you need it.

```bash
npm install text-markov-chain
```

## Usage

### Basic Text Generation

```javascript
const { MarkovTextGenerator } = require('text-markov-chain');

const sourceText = `
  The quick brown fox jumps over the lazy dog.
  The dog was sleeping under the tree.
  The fox was very quick and clever.
`;

const generator = new MarkovTextGenerator(sourceText);
const generatedText = generator.generate(10); // Generate 10 words

console.log(generatedText);
// Example output: "the fox was very quick brown fox jumps over the"
```

### Using Transition Matrix

```javascript
const { TransitionMatrix } = require('text-markov-chain');

const text = 'hello world hello friend world hello';
const matrix = new TransitionMatrix(text);

// Get how many times "hello" transitions to "world"
const occurrences = matrix.getOcurrences('hello', 'world');
console.log(occurrences); // 1

// Get total transitions from "hello"
const total = matrix.getAmountInState('hello');
console.log(total); // 2

// View the entire matrix
matrix.showMatrix();
```

### Reading Text from File

```javascript
const { MarkovTextGenerator, readTxt } = require('text-markov-chain');

async function generateFromFile() {
  const text = await readTxt('./my-source-text.txt');
  const generator = new MarkovTextGenerator(text);
  const result = generator.generate(20);
  console.log(result);
}

generateFromFile();
```

### ES6 Import Syntax

```javascript
import { MarkovTextGenerator, TransitionMatrix } from 'text-markov-chain';

const generator = new MarkovTextGenerator('your text here');
const text = generator.generate(15);
```

## API

### `MarkovTextGenerator`

Creates a text generator based on Markov chain probabilities.

#### Constructor

```javascript
new MarkovTextGenerator(text: string)
```

- **text**: Source text to build the Markov model from

#### Methods

##### `generate(length?: number): string`

Generates random text based on the trained model.

- **length**: Number of words to generate (default: 10)
- **Returns**: Generated text string

##### `getProbabilityMatrix(): Record<string, ProbabilityWord[]>`

Returns the probability matrix for inspection.

- **Returns**: Object mapping words to their possible next words with probabilities

---

### `TransitionMatrix`

Builds and manages a transition matrix from text.

#### Constructor

```javascript
new TransitionMatrix(text: string)
```

- **text**: Source text to analyze

#### Methods

##### `addElement(from: string, to: string): void`

Manually add a transition to the matrix.

- **from**: Starting word
- **to**: Next word

##### `getOcurrences(from: string, to: string): number`

Get the number of times a specific transition occurs.

- **from**: Starting word
- **to**: Next word
- **Returns**: Number of occurrences

##### `getAmountInState(fromState: string): number`

Get the total number of transitions from a given word.

- **fromState**: The word to check
- **Returns**: Total number of transitions

##### `showMatrix(): void`

Logs the entire transition matrix to console.

---

### Utility Functions

#### `cleanText(text: string): string`

Cleans text by normalizing whitespace and removing extra line breaks.

#### `readTxt(filePath: string): Promise<string>`

Reads text from a file asynchronously.

#### `getRandomElementArray<T>(arr: T[]): T`

Selects a random element from an array with uniform probability.

#### `getRandomElementArrayByConditionalProb<T>(probabilityArr: T[]): T`

Selects a random element based on conditional probability distribution.

## Examples

### Generate Song Lyrics

```javascript
const { MarkovTextGenerator, readTxt } = require('text-markov-chain');

async function generateLyrics() {
  const lyrics = await readTxt('./song-lyrics.txt');
  const generator = new MarkovTextGenerator(lyrics);

  // Generate 4 lines of ~8 words each
  for (let i = 0; i < 4; i++) {
    console.log(generator.generate(8));
  }
}

generateLyrics();
```

### Analyze Text Patterns

```javascript
const { TransitionMatrix } = require('text-markov-chain');

const text = 'I love programming. Programming is fun. Fun is what I love.';
const matrix = new TransitionMatrix(text);

// See what words commonly follow "is"
matrix.showMatrix();
```

## Contributing

Contributions are welcome! If you have suggestions or find any issues, please feel free to open an issue or submit a pull request.

### Development

```bash
# Install dependencies
npm install

# Run tests
npm test

# Build the library
npm run build

# Run build and test
npm run build-test
```

## License

MIT

## Author

Damian Sire <damiansirecontacto@gmail.com> (https://damiansire.com)

## Repository

https://github.com/damiansire/ts-toolkit/tree/main/packages/probability/markov-chain
