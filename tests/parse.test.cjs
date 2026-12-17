const test = require('node:test');
const assert = require('node:assert/strict');
global.window = {};
require('../parse.js');
const parse = window.parseRecipe;

test('unbulleted items and unnumbered directions', () => {
  const result = parse('Sample A:\n2 units A\n1 unit B\n\nMix A with B.\nServe.');
  assert.equal(result.title, 'Sample A');
  assert.deepEqual(result.ingredients, ['2 units A', '1 unit B']);
  assert.deepEqual(result.steps, ['Mix A with B.', 'Serve.']);
});

test('bullets, fractions and uncertain quantities remain editable', () => {
  const result = parse('Sample B:\r\n- Unit A\r\n- 1/4 cup B\r\nCombine A and B.');
  assert.deepEqual(result.ingredients, ['Unit A', '1/4 cup B']);
  assert.deepEqual(result.steps, ['Combine A and B.']);
});

test('paragraphs without a method label', () => {
  const result = parse('Sample C:\n- Item A\n\nMix A.\n\nRemove A.\u00a0\n\nMeanwhile, prepare B.');
  assert.deepEqual(result.steps, ['Mix A.', 'Remove A.', 'Meanwhile, prepare B.']);
});

test('an ingredient list can stand alone', () => {
  const result = parse('Sample D:\n2.5 units A\n1 unit B');
  assert.deepEqual(result.ingredients, ['2.5 units A', '1 unit B']);
  assert.deepEqual(result.steps, []);
});

test('Unicode line separators and explicit instructions', () => {
  const result = parse('Sample E:\n* A\n* B\n\nInstructions\n1. First.\u2028\n2. Second.\u20283. Third.');
  assert.deepEqual(result.ingredients, ['A', 'B']);
  assert.deepEqual(result.steps, ['First.', 'Second.', 'Third.']);
});

test('website headings, metadata and source links are preserved', () => {
  const result = parse('https://example.org/test\n# Sample F\nDescription.\nPrep Time\n20 mins\n## Ingredients\n▢ A\n- [ ] B\n• ½ unit C\n## Directions\nStep 1\nFirst.\nStep 2: Second. Step 3: Third.\nNotes:\nNote.');
  assert.deepEqual(result, {
    title: 'Sample F', ingredients: ['A', 'B', '½ unit C'],
    steps: ['First.', 'Second.', 'Third.'],
    notes: 'Description.\nPrep Time\n20 mins\nNote.',
    source: 'https://example.org/test'
  });
});

test('empty input, bare URLs and directions without a title', () => {
  assert.deepEqual(parse(''), {title:'', ingredients:[], steps:[], notes:'', source:''});
  assert.equal(parse('Source: https://example.org').source, 'https://example.org');
  assert.deepEqual(parse('Instructions: First.').steps, ['First.']);
});

test('method headings take precedence over a leading verb', () => {
  const result = parse('Sample G\nIngredients:\nBrown A\nDry B\nInstructions\n1. First. 2. Second.');
  assert.deepEqual(result.ingredients, ['Brown A', 'Dry B']);
  assert.deepEqual(result.steps, ['First.', 'Second.']);
});

test('example backup is empty', () => {
  assert.deepEqual(require('../examples/empty-cookbook.json'), {version:1, recipes:[], list:[]});
});
