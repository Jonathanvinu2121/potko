// Adds another restaurant with its first admin, who then sets up everything else in the app
// (tables, menu, staff) from the admin screens.
//
//   npm run restaurant:add -- "Street Feast Mall Road" "Priya" "A-201" "a-strong-password" 4321
//                              restaurant name         admin   Staff ID  password           approval PIN (optional)
require('dotenv').config({ quiet: true });

const { pool } = require('../db');
const { createRestaurant } = require('../restaurants');

async function main() {
  const [restaurantName, adminName, loginId, password, pin] = process.argv.slice(2);
  if (!restaurantName || !adminName || !loginId || !password) {
    console.error('Usage: npm run restaurant:add -- "<restaurant name>" "<admin name>" "<staff id>" "<password>" [pin]');
    process.exit(1);
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // The restaurant, its admin, and one floor, dining area and kitchen terminal to start with.
    const { code } = await createRestaurant(client, { restaurantName, adminName, loginId, password, pin });
    await client.query('COMMIT');
    console.log(`Added "${restaurantName}", restaurant code ${code}. ${adminName} can now sign in as Admin with that code and the Staff ID ${loginId}.`);
    console.log('The app then leads through the rest: tables, menu, kitchens, staff and bills.');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

main()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
