const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');

async function analyzeGlobalState() {
  try {
    console.log('🔍 Analyzing Global State Database...\n');

    const dbPath = '/mnt/h/temp/globalStorage/state.vscdb';

    if (!fs.existsSync(dbPath)) {
      console.error('❌ Database not found:', dbPath);
      return;
    }

    const fileStats = fs.statSync(dbPath);
    console.log(`📊 Database size: ${(fileStats.size / 1024 / 1024).toFixed(2)} MB\n`);

    // Initialize SQL.js
    const SQL = await initSqlJs();
    const fileBuffer = fs.readFileSync(dbPath);
    const db = new SQL.Database(fileBuffer);

    // Get database schema
    console.log('📋 Database Schema:\n');
    const tables = db.exec(`
      SELECT name, sql
      FROM sqlite_master
      WHERE type='table'
      ORDER BY name
    `);

    if (tables.length > 0 && tables[0].values) {
      tables[0].values.forEach(([tableName, sql]) => {
        console.log(`Table: ${tableName}`);
        console.log(`SQL: ${sql}\n`);
      });
    }

    // Get all keys from ItemTable
    console.log('\n🔑 All Keys in ItemTable:\n');
    const allKeys = db.exec(`SELECT key FROM ItemTable ORDER BY key`);

    if (allKeys.length > 0 && allKeys[0].values) {
      const keys = allKeys[0].values.map(row => row[0]);
      console.log(`Total keys: ${keys.length}\n`);

      // Group keys by prefix
      const keyGroups = {};
      keys.forEach(key => {
        const prefix = key.split('.')[0] || 'no-prefix';
        if (!keyGroups[prefix]) {
          keyGroups[prefix] = [];
        }
        keyGroups[prefix].push(key);
      });

      // Show grouped keys
      Object.keys(keyGroups).sort().forEach(prefix => {
        console.log(`\n📁 ${prefix} (${keyGroups[prefix].length} keys):`);
        keyGroups[prefix].forEach(key => {
          console.log(`   - ${key}`);
        });
      });
    }

    // Look for LLM-related keys
    console.log('\n\n🤖 Searching for LLM/AI-related keys...\n');
    const llmKeywords = ['ai', 'llm', 'chat', 'generation', 'prompt', 'composer', 'copilot', 'assistant', 'response', 'conversation', 'message'];

    const searchResults = {};
    llmKeywords.forEach(keyword => {
      const results = db.exec(`
        SELECT key, length(value) as size
        FROM ItemTable
        WHERE key LIKE '%${keyword}%'
        ORDER BY key
      `);

      if (results.length > 0 && results[0].values && results[0].values.length > 0) {
        searchResults[keyword] = results[0].values;
      }
    });

    Object.keys(searchResults).forEach(keyword => {
      console.log(`\n🔍 Keys containing "${keyword}":`);
      searchResults[keyword].forEach(([key, size]) => {
        console.log(`   - ${key} (${size} bytes)`);
      });
    });

    // Sample some interesting values
    console.log('\n\n📄 Sample Data (first 500 chars of interesting keys):\n');

    const interestingPatterns = [
      'aiService%',
      '%chat%',
      '%generation%',
      '%prompt%',
      '%composer%',
      '%conversation%',
      '%message%'
    ];

    interestingPatterns.forEach(pattern => {
      const results = db.exec(`
        SELECT key, value
        FROM ItemTable
        WHERE key LIKE '${pattern}'
        LIMIT 5
      `);

      if (results.length > 0 && results[0].values && results[0].values.length > 0) {
        console.log(`\n🎯 Pattern: ${pattern}\n`);
        results[0].values.forEach(([key, value]) => {
          console.log(`Key: ${key}`);
          const preview = value.toString().substring(0, 500);
          console.log(`Value preview: ${preview}${value.length > 500 ? '...' : ''}`);
          console.log(`Full size: ${value.length} bytes\n`);
        });
      }
    });

    db.close();
    console.log('\n✅ Analysis complete!');

  } catch (error) {
    console.error('❌ Error analyzing database:', error);
  }
}

analyzeGlobalState();
