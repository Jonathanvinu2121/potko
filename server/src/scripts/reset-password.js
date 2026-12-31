// A new password for somebody nobody in the app can give one: the only admin of a restaurant, who forgot it.
// (Everybody else asks their manager or admin: More, Staff, the person, Reset password.)
//
//   npm run password:reset -- A-101 436175
//                             Staff ID  restaurant code, where several restaurants have that Staff ID
//
// Make sure first that it is really them who asks: call the restaurant on a number you already know.
require('dotenv').config({ quiet: true });

const db = require('../db');
const { resetPassword } = require('../passwords');

async function main() {
  const [loginId, code] = process.argv.slice(2);
  if (!loginId) {
    console.error('Usage: npm run password:reset -- <staff id> [restaurant code]');
    process.exitCode = 1;
    return;
  }
  const { people, password } = await db.tx((client) => resetPassword(client, loginId, code ? code.replace(/\D/g, '') : null));
  if (!people.length) throw new Error(`Nobody has the Staff ID ${loginId}${code ? ` in the restaurant with the code ${code}` : ''}.`);
  if (!password) {
    console.log(`Several restaurants have a ${loginId}. Add the code of the right one:`);
    for (const p of people) console.log(`  ${p.code}  ${p.restaurant} (${p.name}, ${p.role})`);
    process.exitCode = 1;
    return;
  }
  const [p] = people;
  console.log(`New password for ${p.name} (${p.role}, ${p.login_id}) at ${p.restaurant}, restaurant code ${p.code}: ${password}`);
  console.log('It is shown only now. They are signed out everywhere, and can choose their own in the app under More, Settings, Password.');
}

main()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => db.pool.end());
