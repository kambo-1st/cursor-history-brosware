const fs = require('fs');
const initSqlJs = require('sql.js');

async function extractComposerConversation() {
  try {
    console.log('🔍 Extracting Composer Conversation...\n');

    const dbPath = '/mnt/h/temp/globalStorage/state.vscdb';
    const SQL = await initSqlJs();
    const fileBuffer = fs.readFileSync(dbPath);
    const db = new SQL.Database(fileBuffer);

    // Get the largest composer conversation
    const result = db.exec(`
      SELECT key, value
      FROM cursorDiskKV
      WHERE key LIKE 'composerData:%'
      ORDER BY length(value) DESC
      LIMIT 1
    `);

    if (result.length > 0 && result[0].values && result[0].values.length > 0) {
      const [key, value] = result[0].values[0];
      console.log(`Key: ${key}`);
      console.log(`Size: ${(value.length / 1024).toFixed(2)} KB\n`);

      const data = JSON.parse(value.toString());

      console.log('📊 Composer Data Structure:\n');
      console.log(`Composer ID: ${data.composerId}`);
      console.log(`Created At: ${new Date(data.createdAt).toLocaleString()}`);
      console.log(`Last Updated: ${new Date(data.lastUpdatedAt).toLocaleString()}`);
      console.log(`Status: ${data.status}`);
      console.log(`Is Agentic: ${data.isAgentic}`);
      console.log(`Conversation bubbles: ${data.conversation ? data.conversation.length : 0}\n`);

      if (data.conversation && data.conversation.length > 0) {
        console.log('💬 Conversation:\n');
        console.log('='.repeat(80));

        data.conversation.forEach((bubble, index) => {
          console.log(`\n[Bubble ${index + 1}] Type: ${bubble.type === 1 ? 'USER' : 'ASSISTANT'}`);
          console.log(`Bubble ID: ${bubble.bubbleId}`);

          // User message
          if (bubble.richText) {
            try {
              const richTextData = JSON.parse(bubble.richText);
              const extractText = (node) => {
                if (node.text) return node.text;
                if (node.children) {
                  return node.children.map(extractText).join('');
                }
                return '';
              };
              const userText = extractText(richTextData.root);
              if (userText.trim()) {
                console.log(`\n👤 USER:`);
                console.log(userText.trim());
              }
            } catch (e) {
              // Skip if can't parse
            }
          }

          // AI response
          if (bubble.response) {
            console.log(`\n🤖 ASSISTANT:`);
            console.log(bubble.response.substring(0, 2000));
            if (bubble.response.length > 2000) {
              console.log(`\n... (truncated, total ${bubble.response.length} chars)`);
            }
          }

          // Code blocks
          if (bubble.suggestedCodeBlocks && bubble.suggestedCodeBlocks.length > 0) {
            console.log(`\n📝 Code blocks: ${bubble.suggestedCodeBlocks.length}`);
            bubble.suggestedCodeBlocks.forEach((block, idx) => {
              console.log(`  ${idx + 1}. ${block.filePath || 'Unknown file'} (${block.code?.length || 0} chars)`);
            });
          }

          console.log('\n' + '-'.repeat(80));
        });
      }

      // Save full conversation to JSON file
      const outputFile = 'composer-conversation-full.json';
      fs.writeFileSync(outputFile, JSON.stringify(data, null, 2));
      console.log(`\n✅ Full conversation saved to: ${outputFile}`);

      // Also save just the conversation messages in a readable format
      const readableOutput = data.conversation.map((bubble, index) => {
        const result = {
          bubbleNumber: index + 1,
          type: bubble.type === 1 ? 'USER' : 'ASSISTANT',
          bubbleId: bubble.bubbleId,
          userMessage: '',
          assistantResponse: '',
          codeBlocks: []
        };

        if (bubble.richText) {
          try {
            const richTextData = JSON.parse(bubble.richText);
            const extractText = (node) => {
              if (node.text) return node.text;
              if (node.children) return node.children.map(extractText).join('');
              return '';
            };
            result.userMessage = extractText(richTextData.root).trim();
          } catch (e) {}
        }

        if (bubble.response) {
          result.assistantResponse = bubble.response;
        }

        if (bubble.suggestedCodeBlocks) {
          result.codeBlocks = bubble.suggestedCodeBlocks.map(block => ({
            filePath: block.filePath,
            code: block.code,
            language: block.language
          }));
        }

        return result;
      });

      fs.writeFileSync('composer-conversation-readable.json', JSON.stringify(readableOutput, null, 2));
      console.log(`✅ Readable conversation saved to: composer-conversation-readable.json`);
    }

    db.close();
    console.log('\n✅ Extraction complete!');

  } catch (error) {
    console.error('❌ Error:', error);
  }
}

extractComposerConversation();
