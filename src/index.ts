// Main exports
export { TransitionMatrix } from "./libs/transition-matrix";
export { MarkovTextGenerator } from "./libs/text-generator";
export { getRandomElementArray, getRandomElementArrayByConditionalProb } from "./libs/random";
export { cleanText } from "./libs/text";
export { readTxt } from "./libs/file";

// CommonJS compatibility
const { TransitionMatrix } = require("./libs/transition-matrix");
const { MarkovTextGenerator } = require("./libs/text-generator");
const { getRandomElementArray, getRandomElementArrayByConditionalProb } = require("./libs/random");
const { cleanText } = require("./libs/text");
const { readTxt } = require("./libs/file");

module.exports = {
  TransitionMatrix,
  MarkovTextGenerator,
  getRandomElementArray,
  getRandomElementArrayByConditionalProb,
  cleanText,
  readTxt,
};
module.exports.__esModule = true;
