const fs = require('fs');
const initSqlJs = require('sql.js');

async function exploreCursorDiskKV() {
  try {
    console.log('🔍 Exploring cursorDiskKV table...\n');

    const dbPath = '/mnt/h/temp/globalStorage/state.vscdb';
    const SQL = await initSqlJs();
    const fileBuffer = fs.readFileSync(dbPath);
    const db = new SQL.Database(fileBuffer);

    // Get all keys grouped by pattern
    const allKeys = db.exec(`SELECT key, length(value) as size FROM cursorDiskKV ORDER BY size DESC LIMIT 50`);

    if (allKeys.length > 0 && allKeys[0].values) {
      console.log('📊 Top 50 largest keys in cursorDiskKV:\n');
      allKeys[0].values.forEach(([key, size], index) => {
        console.log(`${index + 1}. ${key} (${(size / 1024).toFixed(2)} KB)`);
      });
    }

    // Look for specific patterns that might contain LLM responses
    console.log('\n\n🔍 Searching for conversation/response patterns...\n');

    const patterns = [
      '%conversation%',
      '%response%',
      '%message%',
      '%chat%',
      '%composer%',
      '%generation%',
      '%prompt%',
      '%llm%',
      '%aiService%'
    ];

    patterns.forEach(pattern => {
      const results = db.exec(`
        SELECT key, length(value) as size
        FROM cursorDiskKV
        WHERE key LIKE '${pattern}'
        ORDER BY size DESC
        LIMIT 10
      `);

      if (results.length > 0 && results[0].values && results[0].values.length > 0) {
        console.log(`\n🎯 Pattern "${pattern}":`);
        results[0].values.forEach(([key, size]) => {
          console.log(`   - ${key} (${(size / 1024).toFixed(2)} KB)`);
        });
      }
    });

    // Sample one large value
    console.log('\n\n📄 Sample of largest value:\n');
    const largestResult = db.exec(`
      SELECT key, value
      FROM cursorDiskKV
      ORDER BY length(value) DESC
      LIMIT 1
    `);

    if (largestResult.length > 0 && largestResult[0].values) {
      const [key, value] = largestResult[0].values[0];
      console.log(`Key: ${key}`);
      console.log(`Size: ${(value.length / 1024).toFixed(2)} KB\n`);

      const preview = value.toString().substring(0, 2000);
      console.log('Preview (first 2000 chars):');
      console.log(preview);
      console.log('\n...\n');

      // Try to parse as JSON
      try {
        const parsed = JSON.parse(value.toString());
        console.log('\n📊 JSON Structure (keys):');
        if (typeof parsed === 'object' && parsed !== null) {
          console.log(Object.keys(parsed));

          // If it's an array, show first element structure
          if (Array.isArray(parsed)) {
            console.log(`\nArray length: ${parsed.length}`);
            if (parsed.length > 0) {
              console.log('\nFirst element:');
              console.log(JSON.stringify(parsed[0], null, 2).substring(0, 1000));
            }
          }
        }
      } catch (e) {
        console.log('Not valid JSON');
      }
    }

    db.close();
    console.log('\n\n✅ Exploration complete!');

  } catch (error) {
    console.error('❌ Error:', error);
  }
}

exploreCursorDiskKV();
