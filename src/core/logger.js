'use strict';
const fs = require('node:fs');
const path = require('node:path');
const LIMIT = 1024 * 1024;
const SECRET_ENV = ['GEMINI_API_KEY', 'BRAVE_API_KEY', 'TAVILY_API_KEY'];

// Remove chaves de API do texto antes de ir para o console ou para o arquivo.
function redact(text, env = process.env) {
  let out = String(text);
  for (const name of SECRET_ENV) {
    const value = env[name];
    if (typeof value === 'string' && value.length >= 8)
      out = out.split(value).join('[oculto]');
  }
  return out
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[oculto]')
    .replace(/\b(Bearer|Token)\s+[A-Za-z0-9._~+/=-]{12,}/gi, '$1 [oculto]')
    .replace(/\bsk-[A-Za-z0-9_-]{16,}/g, '[oculto]');
}

function createLogger(root) {
  const directory = path.join(root, 'logs'),
    file = path.join(directory, 'quanxi.ndjson');
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  function write(level, message) {
    const text = redact(message)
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
module.exports = { createLogger, redact };
