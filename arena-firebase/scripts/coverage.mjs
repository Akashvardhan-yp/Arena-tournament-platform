// Report action names implemented in the active PHP-backed handler registry.
// Historical Firebase-only handler files are excluded. This is a static name check,
// not proof of endpoint correctness or full migration coverage.
// Usage: npm run coverage
import fs from 'node:fs';
import path from 'node:path';

const actionDir = 'src/actions';
const handlerDir = 'src/firebase/handlers';
const actions = fs.readdirSync(actionDir)
  .filter(file => file.endsWith('.ts'))
  .map(file => file.slice(0, -3))
  .sort();

// Only index.ts is imported by the active PHP-backed shim. The old core.ts
// and growth.ts files are retained as historical references and must not count.
const handlerSource = fs.readFileSync(path.join(handlerDir, 'index.ts'), 'utf8');
const implemented = new Set(actions.filter(action =>
  new RegExp('\\b' + action + '\\s*:').test(handlerSource)
));
const missing = actions.filter(action => !implemented.has(action));
const intentionallyUnavailable = new Set([
  'addStoreOrderItem',
  'createStoreOrderWithPayment',
  'loadDailyQuestClaims',
  'purchaseCouponWithCoins',
  'purchaseCouponWithPayment',
  'reviewDailyQuestClaim',
  'saveYoutubeApiKey',
]);
const unexpected = missing.filter(action => !intentionallyUnavailable.has(action));
const newlyImplemented = [...intentionallyUnavailable].filter(action => implemented.has(action));

console.log('Active PHP handler names detected: ' + implemented.size + '/' + actions.length);
console.log('Documented legacy actions intentionally unavailable (' + missing.length + '):');
console.log(missing.join('\n'));
if (newlyImplemented.length) console.log('Review/refresh the intentional-unavailable list: ' + newlyImplemented.join(', '));
if (unexpected.length) {
  console.error('Actions missing without an explicit porting decision (' + unexpected.length + '):');
  console.error(unexpected.join('\n'));
  process.exitCode = 1;
}
fs.writeFileSync('FIREBASE_HANDLER_TODO.txt', missing.join('\n') + '\n');
const staffScreen = fs.readFileSync('src/app/pages/admin/AdminStaff.tsx', 'utf8');
const appLayout = fs.readFileSync('src/app/components/AppLayout.tsx', 'utf8');
const appRoutes = fs.readFileSync('src/app/app.tsx', 'utf8');
const staffPermissions = new Set(
  [...staffScreen.matchAll(/id:\\s*'([^']+)'/g)].map(match => match[1])
);
const navigationPermissions = new Set(
  [...appLayout.matchAll(/permission:\\s*'([^']+)'/g)].map(match => match[1])
);
const unknownNavigationPermissions = [...navigationPermissions].filter(key => !staffPermissions.has(key));
const staffNavigationPresent = /to:\\s*'\\/admin\\/staff'[^}]*label:\\s*'Staff Management'/.test(appLayout);
const staffRoutePresent = /path="staff"\\s+element=\\{<AdminStaff\\s*\\/>\\}/.test(appRoutes);
const staffComponentImported = /const AdminStaff = lazy\\(\\(\\) => import\\('@\\/app\\/pages\\/admin\\/AdminStaff'\\)\\)/.test(appRoutes);
console.log('Staff permission keys declared: ' + staffPermissions.size);
console.log('Staff navigation permissions validated: ' + navigationPermissions.size);
if (unknownNavigationPermissions.length) {
  console.error('Navigation uses unknown staff permission keys: ' + unknownNavigationPermissions.join(', '));
  process.exitCode = 1;
}
if (!staffNavigationPresent || !staffRoutePresent || !staffComponentImported) {
  console.error('Staff management must have a navigation entry, lazy import and /admin/staff route.');
  process.exitCode = 1;
}

