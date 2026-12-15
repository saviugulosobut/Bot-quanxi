'use strict';
const fs = require('node:fs');
const path = require('node:path');
const LIMIT = 1024 * 1024;
function createLogger(root) {
  const directory = path.join(root, 'logs'),
    file = path.join(directory, 'quanxi.ndjson');
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  function write(level, message) {
    const text = String(message)
      .replace(/[\u0000-\u001f\u007f]/g, ' ')
      .slice(0, 500);
    console[level === 'error' ? 'error' : 'info'](text);
    try {
      const size = fs.statSync(file, { throwIfNoEntry: false })?.size || 0;
      if (size >= LIMIT)
        fs.renameSync(file, path.join(directory, 'quanxi.previous.ndjson'));
      fs.appendFileSync(
        file,
        JSON.stringify({
          time: new Date().toISOString(),
          level,
          message: text,
        }) + '\n',
        { mode: 0o600 },
      );
    } catch (e) {
      console.error('⚠️ Falha ao gravar o log:', e.code || e.name);
    }
  }
  return {
    info: (message) => write('info', message),
    error: (message) => write('error', message),
  };
}
module.exports = { createLogger };
