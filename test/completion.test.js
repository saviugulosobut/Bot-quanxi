'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Store } = require('../src/database/store');
const { createConnection } = require('../src/core/connection');
const { buildRegistry, menuInfo } = require('../src/core/build-registry');
const menus = require('../src/core/menus.json');
const { queueRestore, applyRestore } = require('../src/database/recovery');
const { probe, publicAddress } = require('../src/systems/public-network');

test('menu completo registra os comandos esperados sem perder menus nem aliases', async () => {
  const r = buildRegistry();
  assert.equal(Object.keys(menuInfo).length, 20);
  for (const [menu, commands] of Object.entries(menus)) {
    assert.ok(r.get(menu), menu);
    for (const name of commands) assert.ok(r.get(name), menu + ': ' + name);
    const output = await r.get(menu).run({ prefix: '!' });
    assert.match(output, /QUANXI|⚔️/);
    if (commands.length)
      assert.ok(output.includes('!' + r.get(commands[0]).name));
  }
  assert.equal(r.get('figmenu'), r.get('menufig'));
  assert.deepEqual(r.suggest('musik'), ['play', 'ytmp3', 'menuyt']);
});
test('reconecta em cliente novo e fecha cada instância uma vez', async () => {
  const clients = [],
    timers = new Map();
  let next = 0;
  const timersMock = {
    setTimeout(fn) {
      const id = ++next;
      timers.set(id, fn);
      return id;
    },
    clearTimeout(id) {
      timers.delete(id);
    },
  };
  const manager = createConnection({
    makeClient() {
      const client = new EventEmitter();
      client.destroyed = 0;
      client.initialize = async () => {};
      client.destroy = async () => {
        client.destroyed++;
      };
      clients.push(client);
      return client;
    },
    configure() {},
    timers: timersMock,
    delay: 1,
  });
  manager.start();
  clients[0].emit('ready');
  clients[0].emit('disconnected', 'offline');
  clients[0].emit('disconnected', 'offline');
  assert.equal(timers.size, 1);
  const [id, retry] = [...timers][0];
  timers.delete(id);
  await retry();
  assert.equal(clients.length, 2);
  assert.equal(clients[0].destroyed, 1);
  await manager.stop();
  assert.equal(clients[1].destroyed, 1);
  assert.equal(timers.size, 0);
});
test('restauração troca banco consistente e mantém uma cópia anterior', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'quanxi-restore-')),
    database = path.join(root, 'quanxi.sqlite');
  const backupDir = path.join(root, 'backups');
  const backup = path.join(backupDir, 'quanxi-2026-12-14.sqlite');
  try {
    let store = new Store(database);
    store.setSetting('global', 'prefix', '!');
    await store.backup(backup);
    store.setSetting('global', 'prefix', '?');
    store.close();
    assert.throws(() =>
      queueRestore(root, path.join(root, '..', 'quanxi-2026-12-14.sqlite')),
    );
    queueRestore(root, backup);
    assert.equal(await applyRestore(root, database), true);
    store = new Store(database);
    assert.equal(store.setting('global', 'prefix'), '!');
    store.close();
    const files = fs
      .readdirSync(backupDir)
      .filter((name) => name.endsWith('.sqlite'));
    assert.equal(files.length, 2);
    const rollback = new Store(
      path.join(
        backupDir,
        files.find((name) => name !== path.basename(backup)),
      ),
    );
    assert.equal(rollback.setting('global', 'prefix'), '?');
    rollback.close();
    assert.equal(await applyRestore(root, database), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
test('diagnóstico HTTP bloqueia resolução para endereços internos e usa o endereço validado', async () => {
  assert.equal(publicAddress('::ffff:127.0.0.1'), false);
  await assert.rejects(
    probe('https://public.example.org', {
      lookup: async () => [{ address: '10.0.0.1', family: 4 }],
    }),
    /públicos/,
  );
  let actual;
  const transport = {
    request(_url, options, done) {
      options.lookup(null, {}, (_error, ip) => {
        actual = ip;
      });
      return {
        on() {},
        setTimeout() {},
        end() {
          done({ statusCode: 204, headers: {}, destroy() {} });
        },
      };
    },
  };
  const value = await probe('https://public.example.org', {
    lookup: async () => [{ address: '8.8.8.8', family: 4 }],
    transport,
  });
  assert.equal(value.status, 204);
  assert.equal(actual, '8.8.8.8');
});
test('downloads validam o domínio de origem e assinatura antes de enviar', () => {
  const { platformUrl, mediaType } = require('../src/commands/downloads');
  assert.ok(platformUrl('https://www.tiktok.com/test', ['tiktok.com']));
  assert.equal(
    platformUrl('https://tiktok.com.attacker.example', ['tiktok.com']),
    null,
  );
  assert.equal(
    platformUrl('https://secret@tiktok.com/test', ['tiktok.com']),
    null,
  );
  assert.equal(mediaType('image/png', Buffer.from('<html>')), null);
  assert.equal(
    mediaType('image/png', Buffer.from('89504e470d0a1a0a', 'hex')),
    'png',
  );
});
test('pedido ativo não pode ser trocado sem ciência do destinatário', () => {
  const store = new Store(':memory:');
  store.propose('group', 'a', 'b');
  assert.throws(() => store.propose('group', 'c', 'b'), /pending/);
  assert.equal(store.respond('group', 'b', true).sender, 'a');
  store.close();
});
test('animação WebP produz GIF animado e MP4', async () => {
  const { Resvg } = require('@resvg/resvg-js');
  const { convert, stickerConvert, textSvg } = require('../src/systems/media');
  const png = new Resvg(textSvg('QUANXI')).render().asPng();
  const source = await convert(png, 'webp', {
    filter:
      "loop=loop=15:size=1:start=0,eq=brightness='0.10*sin(2*PI*t)':eval=frame",
    animated: true,
  });
  assert.ok(source.includes(Buffer.from('ANIM')));
  const gif = await stickerConvert(source, 'gif');
  const mp4 = await stickerConvert(source, 'mp4');
  assert.equal(gif.subarray(0, 6).toString(), 'GIF89a');
  assert.equal(mp4.subarray(4, 8).toString(), 'ftyp');
  const { spawnSync } = require('node:child_process');
  const probe = spawnSync(
    'ffprobe',
    [
      '-v',
      'error',
      '-count_frames',
      '-select_streams',
      'v:0',
      '-show_entries',
      'stream=nb_read_frames',
      '-of',
      'csv=p=0',
      'pipe:0',
    ],
    { input: mp4 },
  );
  assert.equal(probe.status, 0);
  assert.ok(Number(probe.stdout.toString()) > 1);
  const seconds = await require('../src/systems/duration').mediaDuration(
    mp4,
    'mp4',
  );
  assert.ok(seconds > 0 && seconds < 8);
});
test('provedor de mídia funciona com contrato HTTP local e só envia após autorização explícita', async () => {
  const http = require('node:http'),
    { once } = require('node:events');
  let requests = 0;
  const server = http.createServer(async (req, res) => {
    requests++;
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks));
    assert.equal(body.platform, 'gdrive');
    assert.equal(body.url, 'https://drive.google.com/file/d/test/view');
    assert.equal(req.headers.authorization, 'Bearer local-fixture');
    res.writeHead(200, { 'content-type': 'application/pdf' });
    res.end('%PDF-1.4\nfixture');
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const before = [
    process.env.AUTHORIZED_MEDIA_ENDPOINT,
    process.env.AUTHORIZED_MEDIA_KEY,
  ];
  process.env.AUTHORIZED_MEDIA_ENDPOINT =
    'http://127.0.0.1:' + server.address().port;
  process.env.AUTHORIZED_MEDIA_KEY = 'local-fixture';
  try {
    const cmd = buildRegistry().get('gdrive'),
      link = 'https://drive.google.com/file/d/test/view';
    let sent;
    const ctx = {
      args: [link],
      chatId: 'test',
      client: {
        sendMessage: async (...params) => {
          sent = params;
        },
      },
    };
    assert.match(await cmd.run(ctx), /Abra na plataforma/);
    assert.equal(requests, 0);
    await cmd.run({ ...ctx, args: [link, 'autorizado'] });
    assert.equal(requests, 1);
    assert.equal(sent[1].mimetype, 'application/pdf');
    assert.equal(sent[2].sendMediaAsDocument, true);
  } finally {
    for (const [i, k] of [
      'AUTHORIZED_MEDIA_ENDPOINT',
      'AUTHORIZED_MEDIA_KEY',
    ].entries()) {
      if (before[i] === undefined) delete process.env[k];
      else process.env[k] = before[i];
    }
    server.close();
  }
});
test('pesquisa YouTube usa resultado de busca e detalhes para exibir duração', async () => {
  const r = buildRegistry(),
    before = process.env.YOUTUBE_API_KEY,
    fetchBefore = global.fetch;
  process.env.YOUTUBE_API_KEY = 'fixture';
  global.fetch = async (url) => {
    const parsed = new URL(url);
    assert.equal(parsed.hostname, 'www.googleapis.com');
    const body = parsed.pathname.endsWith('/search')
      ? { items: [{ id: { videoId: 'a1b2c3d4e5f' } }] }
      : {
          items: [
            {
              id: 'a1b2c3d4e5f',
              snippet: {
                title: 'Vídeo',
                channelTitle: 'Canal',
                thumbnails: {
                  medium: {
                    url: 'https://i.ytimg.com/vi/a1b2c3d4e5f/mqdefault.jpg',
                  },
                },
              },
              contentDetails: { duration: 'PT1M20S' },
            },
          ],
        };
    return new Response(JSON.stringify(body), {
      headers: { 'content-type': 'application/json' },
    });
  };
  try {
    const output = await r.get('play').run({ text: 'vídeo' });
    assert.match(output, /Canal · 1m 20s/);
    assert.match(output, /Miniatura: https:/);
  } finally {
    global.fetch = fetchBefore;
    if (before === undefined) delete process.env.YOUTUBE_API_KEY;
    else process.env.YOUTUBE_API_KEY = before;
  }
});
test('encerramento fecha Chrome quando a biblioteca não usa a propriedade connected', async () => {
  let calls = 0;
  const c = new EventEmitter();
  c.initialize = async () => {};
  c.destroy = async () => {};
  c.pupBrowser = {
    connected: true,
    close: async () => {
      calls++;
      c.pupBrowser.connected = false;
    },
  };
  const conn = createConnection({ makeClient: () => c, configure() {} });
  conn.start();
  await conn.stop();
  assert.equal(calls, 1);
});
test('jogo da memória persiste a rodada e atribui um único ponto', () => {
  const store = new Store(':memory:');
  const { playGrid } = require('../src/systems/grid-games');
  const fixed = (max) => max - 1;
  assert.match(playGrid(store, 'g', 'a', 'memoria', [], fixed), /1.*8/);
  assert.throws(
    () => playGrid(store, 'g', 'a', 'memoria', ['1', '1'], fixed),
    /duas cartas/,
  );
  for (let i = 1; i <= 4; i++)
    assert.match(
      playGrid(store, 'g', 'a', 'memoria', [String(i), String(i + 4)], fixed),
      /Par encontrado/,
    );
  assert.equal(
    store.get(
      'SELECT points FROM game_scores WHERE chat_id=? AND user_id=?',
      'g',
      'a',
    ).points,
    1,
  );
  assert.equal(
    store.get(
      'SELECT state FROM game_sessions WHERE chat_id=? AND user_id=?',
      'g',
      'a',
    ),
    undefined,
  );
  store.close();
});
test('reconexão aguarda fechar navegador anterior se destroy e close falharem', async () => {
  const timers = new Map();
  let timerId = 0,
    clients = 0;
  const mock = {
    setTimeout(fn) {
      const id = ++timerId;
      timers.set(id, fn);
      return id;
    },
    clearTimeout(id) {
      timers.delete(id);
    },
  };
  const browser = {
    connected: true,
    close: async () => {
      throw Error('ainda em uso');
    },
  };
  const c = new EventEmitter();
  c.initialize = async () => {};
  c.destroy = async () => {
    throw Error('falhou');
  };
  c.pupBrowser = browser;
  const manager = createConnection({
    makeClient: () => {
      clients++;
      return c;
    },
    configure() {},
    timers: mock,
    onError() {},
  });
  manager.start();
  c.emit('ready');
  c.emit('disconnected', 'offline');
  const fire = async () => {
    const [id, fn] = [...timers][0];
    timers.delete(id);
    await fn();
  };
  await fire();
  assert.equal(clients, 1);
  assert.equal(timers.size, 1);
  browser.close = async () => {
    browser.connected = false;
  };
  await fire();
  assert.equal(clients, 2);
  await manager.stop();
});
test('menus exibem recursos novos e ajuda mostra o prefixo selecionado', async () => {
  const r = buildRegistry();
  const cases = {
    menugrupo: ['mensagemauto', 'reputacao', 'eventoxp'],
    menuamor: ['convidaramizade', 'aceitarsocial'],
    menuutil: ['favoritar', 'favoritos'],
    menurpg: ['missoes', 'criarcla'],
    menueco: ['mercado', 'colecao'],
    menujogos: ['torneio', 'temporada'],
  };
  for (const [menu, names] of Object.entries(cases)) {
    const text = await r.get(menu).run({ prefix: '?' });
    for (const name of names)
      assert.ok(text.includes('?' + name), menu + ': ' + name);
  }
});
