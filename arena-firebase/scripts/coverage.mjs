// Lists which of the original app actions already have a Firebase implementation.
// Usage: npm run coverage
import fs from 'fs';
const actions = fs.readdirSync('src/actions').filter(f => f.endsWith('.ts')).map(f => f.replace('.ts', ''));
const src = ['core', 'growth'].map(f => fs.readFileSync(`src/firebase/handlers/${f}.ts`, 'utf8')).join('\n');
const done = new Set(actions.filter(a => new RegExp(`\\b${a}\\s*:`).test(src)));
const todo = actions.filter(a => !done.has(a));
console.log(`Ported: ${done.size}/${actions.length}`);
console.log(`\nNOT ported yet (${todo.length}):\n` + todo.join('\n'));
fs.writeFileSync('PORTING_TODO.txt', todo.join('\n') + '\n');
