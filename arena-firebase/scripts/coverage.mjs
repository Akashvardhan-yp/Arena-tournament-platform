// Report detected action handlers across every handler source, including index.ts.
// This is a static name check, not proof of endpoint correctness or full migration coverage.
// Usage: npm run coverage
import fs from 'node:fs';
import path from 'node:path';

const actionDir = 'src/actions';
const handlerDir = 'src/firebase/handlers';
const actions = fs.readdirSync(actionDir)
  .filter(file => file.endsWith('.ts'))
  .map(file => file.slice(0, -3))
  .sort();

const handlerFiles = fs.readdirSync(handlerDir)
  .filter(file => file.endsWith('.ts'))
  .map(file => path.join(handlerDir, file));
const handlerSource = handlerFiles.map(file => fs.readFileSync(file, 'utf8')).join('\n');
const implemented = new Set(actions.filter(action =>
  new RegExp('\\b' + action + '\\s*:').test(handlerSource)
));
const missing = actions.filter(action => !implemented.has(action));

console.log('Firebase handler coverage: ' + implemented.size + '/' + actions.length);
console.log('Firebase actions without a detected handler (' + missing.length + '):');
console.log(missing.join('\n'));
fs.writeFileSync('FIREBASE_HANDLER_TODO.txt', missing.join('\n') + '\n');
