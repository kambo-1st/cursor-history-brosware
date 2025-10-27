const fs = require('fs');
const initSqlJs = require('sql.js');

async function dumpAICodeTracking() {
  try {
    console.log('🔍 Dumping AI Code Tracking Data...\n');

    const dbPath = '/mnt/h/temp/globalStorage/state.vscdb';
    const SQL = await initSqlJs();
    const fileBuffer = fs.readFileSync(dbPath);
    const db = new SQL.Database(fileBuffer);

    // Get the large AI tracking data
    const result = db.exec(`
      SELECT key, value
      FROM ItemTable
      WHERE key = 'aiCodeTrackingLines'
    `);

    if (result.length > 0 && result[0].values && result[0].values.length > 0) {
      const [key, value] = result[0].values[0];
      console.log(`Key: ${key}`);
      console.log(`Size: ${value.length} bytes\n`);

      // Try to parse as JSON
      try {
        const parsed = JSON.parse(value.toString());
        console.log('📊 Parsed JSON Structure:\n');
        console.log(JSON.stringify(parsed, null, 2));

        // Save to file
        fs.writeFileSync('aiCodeTrackingLines.json', JSON.stringify(parsed, null, 2));
        console.log('\n✅ Saved to aiCodeTrackingLines.json');
      } catch (e) {
        console.log('❌ Not valid JSON, showing raw data:\n');
        console.log(value.toString());
      }
    }

    // Also check cursorDiskKV table
    console.log('\n\n🔍 Checking cursorDiskKV table...\n');

    const allCursorKV = db.exec(`SELECT key FROM cursorDiskKV ORDER BY key`);

    if (allCursorKV.length > 0 && allCursorKV[0].values) {
      console.log(`Found ${allCursorKV[0].values.length} keys in cursorDiskKV:\n`);
      allCursorKV[0].values.forEach(([key]) => {
        // Get size
        const sizeResult = db.exec(`SELECT length(value) as size FROM cursorDiskKV WHERE key = ?`, [key]);
        const size = sizeResult[0].values[0][0];
        console.log(`  - ${key} (${size} bytes)`);
      });

      // Sample some large values
      console.log('\n\n📄 Large values from cursorDiskKV:\n');
      allCursorKV[0].values.forEach(([key]) => {
        const dataResult = db.exec(`SELECT value, length(value) as size FROM cursorDiskKV WHERE key = ?`, [key]);
        const [value, size] = dataResult[0].values[0];

        if (size > 1000) {
          console.log(`\n🎯 ${key} (${size} bytes):`);
          const preview = value.toString().substring(0, 1000);
          console.log(preview + (size > 1000 ? '...\n' : '\n'));
        }
      });
    }

    db.close();
    console.log('\n✅ Analysis complete!');

  } catch (error) {
    console.error('❌ Error:', error);
  }
}

dumpAICodeTracking();
