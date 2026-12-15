'use strict';
const { MessageMedia } = require("../core/whatsapp-values");
const { request } = require('../systems/http');
const { idFrom } = require('./youtube');
const { mediaDuration } = require('../systems/duration');
const sites = {
  tiktok: ['tiktok.com'],
  instagram: ['instagram.com'],
  facebook: ['facebook.com', 'fb.watch'],
  twitter: ['twitter.com', 'x.com'],
  pinterest: ['pinterest.com', 'pin.it'],
  mediafire: ['mediafire.com'],
  gdrive: ['drive.google.com', 'docs.google.com'],
  spotify: ['open.spotify.com'],
  soundcloud: ['soundcloud.com'],
};
function platformUrl(input, domains) {
  try {
    const url = new URL(input);
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.port ||
      !domains.some((d) => url.hostname === d || url.hostname.endsWith('.' + d))
    )
      return null;
    url.hash = '';
    return url;
  } catch {
    return null;
  }
}
function mediaType(type, buffer) {
  if (
    type === 'audio/mpeg' &&
    (buffer.subarray(0, 3).toString() === 'ID3' ||
      (buffer[0] === 255 && (buffer[1] & 224) === 224))
  )
    return 'mp3';
  if (type === 'video/mp4' && buffer.subarray(4, 8).toString() === 'ftyp')
    return 'mp4';
  if (
    type === 'application/pdf' &&
    buffer.subarray(0, 5).toString() === '%PDF-'
  )
    return 'pdf';
  if (
    type === 'image/png' &&
    buffer.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
  )
    return 'png';
  if (
    type === 'image/jpeg' &&
    buffer.subarray(0, 3).toString('hex') === 'ffd8ff'
  )
    return 'jpg';
  return null;
}
module.exports = (reg) => {
  for (const name of ['ytmp3', 'ytmp4'])
    reg.add({
      name,
      category: 'Downloads',
      usage: 'link ou ID do YouTube',
      description:
        'Mostra o link oficial quando a API não autoriza salvar mídia',
      required: true,
      run: async (c) => {
        const id = idFrom(c.text);
        if (!id) return 'Informe um link ou ID de vídeo válido.';
        return `⚠️ Download não disponibilizado pela API oficial. Abra o vídeo: https://www.youtube.com/watch?v=${id}`;
      },
    });
  for (const [name, domains] of Object.entries(sites))
    reg.add({
      name,
      category: 'Downloads',
      usage: 'https://link [autorizado]',
      description:
        'Obtém arquivo quando um provedor configurado confirma acesso autorizado',
      required: true,
      run: async (c) => {
        if (c.args.length > 2)
          return `Use ${c.prefix || '!'}${name} https://link [autorizado].`;
        const url = platformUrl(c.args[0], domains);
        if (!url) return 'Informe um link HTTPS válido da plataforma.';
        const fallback = `⚠️ Arquivo não disponibilizado para download. Abra na plataforma: ${url.href}`;
        if (
          !process.env.AUTHORIZED_MEDIA_ENDPOINT ||
          c.args[1] !== 'autorizado'
        )
          return fallback;
        let media;
        try {
          const endpoint = new URL(process.env.AUTHORIZED_MEDIA_ENDPOINT);
          const out = await request(endpoint, {
            headers: {
              'content-type': 'application/json',
              ...(process.env.AUTHORIZED_MEDIA_KEY
                ? {
                    authorization: 'Bearer ' + process.env.AUTHORIZED_MEDIA_KEY,
                  }
                : {}),
            },
            method: 'POST',
            body: JSON.stringify({ platform: name, url: url.href }),
            max: 8 * 1024 * 1024,
          });
          if (c.isActive && !c.isActive()) return;
          const type = out.type.split(';')[0],
            ext = mediaType(type, out.data);
          if (!ext) return fallback;
          if (
            ['mp3', 'mp4'].includes(ext) &&
            (await mediaDuration(out.data, ext)) > 120
          )
            return '⚠️ O áudio ou vídeo excede 120 segundos.\n' + fallback;
          media = new MessageMedia(
            type,
            out.data.toString('base64'),
            `arquivo.${ext}`,
          );
        } catch {
          return fallback;
        }
        if (c.isActive && !c.isActive()) return;
        // A send rejection may arrive after WhatsApp accepted the file.
        await require('../systems/media-send').sendMedia(c, media, { sendMediaAsDocument: true });
      },
    });
};
module.exports.platformUrl = platformUrl;
module.exports.mediaType = mediaType;
