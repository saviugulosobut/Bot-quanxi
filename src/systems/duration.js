'use strict';
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const exec = promisify(execFile);
async function mediaDuration(data, extension) {
  if (!['mp3', 'mp4'].includes(extension)) throw new Error('Formato inválido.');
  if (!Buffer.isBuffer(data) || data.length > 8 * 1024 * 1024)
    throw new Error('Mídia excede 8 MB.');
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'quanxi-duration-'));
  try {
    const file = path.join(folder, 'media.' + extension);
    await fs.writeFile(file, data, { mode: 0o600 });
    const { stdout } = await exec(
      'ffprobe',
      [
        '-v',
        'error',
        '-max_alloc',
        '67108864',
        '-protocol_whitelist',
        'file',
        '-f',
        extension === 'mp4' ? 'mov' : 'mp3',
        '-show_entries',
        'format=duration',
        '-of',
        'csv=p=0',
        file,
      ],
      { timeout: 5000, maxBuffer: 8192 },
    );
    const seconds = Number(stdout.trim());
    if (!Number.isFinite(seconds) || seconds <= 0)
      throw new Error('Duração indisponível.');
    return seconds;
  } finally {
    await fs.rm(folder, { recursive: true, force: true });
  }
}
module.exports = { mediaDuration };
