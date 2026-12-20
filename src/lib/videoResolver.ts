// Resolvedor universal de links de vídeo (Imgur páginas/álbuns/.gifv, Dropbox e Google Drive)

const IMGUR_CLIENT_IDS = [
  '546c25a59c58ad7',
  'b3625162d3418ac',
  'c9a6efb3d7932fd'
];

export function normalizeExternalLink(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function quickNormalizeVideoUrl(rawUrl: string): string {
  if (!rawUrl) return '';
  let url = rawUrl.trim();
  if (!/^https?:\/\//i.test(url)) {
    url = 'https://' + url;
  }

  // Dropbox (?dl=0 -> ?raw=1)
  if (/dropbox\.com/i.test(url)) {
    let dlUrl = url
      .replace('www.dropbox.com', 'dl.dropboxusercontent.com')
      .replace('dropbox.com', 'dl.dropboxusercontent.com');
    if (dlUrl.includes('?')) {
      dlUrl = dlUrl.replace(/([?&])dl=[01]/g, '$1raw=1');
      if (!dlUrl.includes('raw=1')) dlUrl += '&raw=1';
    } else {
      dlUrl += '?raw=1';
    }
    return dlUrl;
  }

  // Google Drive (/file/d/ID -> download direto)
  const driveMatch = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i);
  if (driveMatch && driveMatch[1]) {
    return `https://drive.google.com/uc?export=download&id=${driveMatch[1]}`;
  }

  // Imgur direto .gifv / .gif -> .mp4 ou sem extensão
  if (/i\.imgur\.com/i.test(url)) {
    if (/\.mp4(\?.*)?$/i.test(url)) {
      return url.replace(/^http:/i, 'https:');
    }
    if (/\.gifv?(\?.*)?$/i.test(url)) {
      return url.replace(/\.gifv?(\?.*)?$/i, '.mp4').replace(/^http:/i, 'https:');
    }
    const directId = url.match(/i\.imgur\.com\/([a-zA-Z0-9]+)$/i);
    if (directId && directId[1]) {
      return `https://i.imgur.com/${directId[1]}.mp4`;
    }
  }

  // Link de post único do Imgur (não álbum): https://imgur.com/8EwrUmh -> https://i.imgur.com/8EwrUmh.mp4
  const singlePostMatch =
    !/imgur\.com\/(?:a|gallery|t\/)/i.test(url) &&
    url.match(/^https?:\/\/(?:www\.|m\.)?imgur\.com\/([a-zA-Z0-9]{5,12})(?:[/?#]|$)/i);
  if (singlePostMatch && singlePostMatch[1]) {
    return `https://i.imgur.com/${singlePostMatch[1]}.mp4`;
  }

  return url;
}

export async function resolveVideoUrl(rawUrl: string): Promise<{ url: string; error?: string }> {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return { url: '', error: 'Cole o link do vídeo hospedado.' };
  }

  let url = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  // Bloqueia imagens estáticas óbvias
  if (/\.(jpe?g|png|webp|avif|svg)(\?.*)?$/i.test(url)) {
    return {
      url: '',
      error: 'Este link é de uma imagem estática. Cole o link de um vídeo (.mp4) ou álbum de vídeo do Imgur.'
    };
  }

  // Se já for .mp4 direto, Dropbox, Google Drive ou post único do Imgur, normaliza imediatamente
  const quick = quickNormalizeVideoUrl(url);
  if (
    /\.mp4(\?.*)?$/i.test(quick) ||
    /dropboxusercontent\.com/i.test(quick) ||
    /drive\.google\.com\/uc\?/i.test(quick)
  ) {
    return { url: quick };
  }

  // Se for álbum/galeria do Imgur (imgur.com/a/ID ou imgur.com/gallery/ID)
  if (/imgur\.com/i.test(url)) {
    const albumMatch =
      url.match(/imgur\.com\/(?:a|gallery|t\/[^/]+)\/(?:[^/?#]*-)?([a-zA-Z0-9]{5,12})(?:[/?#]|$)/i) ||
      url.match(/imgur\.com\/(?:a|gallery|t\/[^/]+)\/([a-zA-Z0-9]+)/i);
    const singleMatch = !albumMatch ? url.match(/imgur\.com\/([a-zA-Z0-9]{5,12})(?:[/?#]|$)/i) : null;
    const targetId = albumMatch ? albumMatch[1] : singleMatch ? singleMatch[1] : null;
    const isAlbum = Boolean(albumMatch);

    // 1. Tenta API pública do Imgur diretamente do navegador (mais rápido e funciona mesmo se o servidor local estiver em sandbox)
    if (targetId) {
      for (const clientId of IMGUR_CLIENT_IDS) {
        try {
          const endpoint = isAlbum
            ? `https://api.imgur.com/3/album/${targetId}`
            : `https://api.imgur.com/3/image/${targetId}`;
          const res = await fetch(endpoint, {
            headers: {
              Authorization: `Client-ID ${clientId}`,
              Accept: 'application/json'
            }
          });
          if (res.ok) {
            const json = await res.json();
            const data = json?.data;
            const media = isAlbum ? (Array.isArray(data?.images) ? data.images[0] : data) : data;
            if (media) {
              if (media.mp4) {
                return { url: media.mp4.replace(/^http:/i, 'https:') };
              }
              const isVideoMedia =
                media.animated === true ||
                (typeof media.type === 'string' && media.type.includes('video')) ||
                (typeof media.link === 'string' && /\.mp4$/i.test(media.link));
              if (isVideoMedia && media.id) {
                return { url: `https://i.imgur.com/${media.id}.mp4` };
              }
              if (media.type && media.type.startsWith('image/') && !media.animated) {
                return {
                  url: '',
                  error: 'Este link do Imgur é de uma foto estática, não de um vídeo .mp4.'
                };
              }
            }
          }
        } catch {
          // tenta próximo Client-ID
        }
      }
    }

    // 2. Tenta via endpoint do nosso backend (/api/adm?action=resolve-video)
    try {
      const apiRes = await fetch(`/api/adm?action=resolve-video&url=${encodeURIComponent(url)}`);
      const contentType = apiRes.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const json = await apiRes.json();
        if (apiRes.ok && json?.videoUrl) {
          return { url: json.videoUrl };
        }
        if (json?.error && !json?.fallbackClient) {
          return { url: '', error: json.error };
        }
      }
    } catch {
      // continua para proxies
    }

    // 3. Fallback via proxy de HTML público para extrair og:video do álbum do Imgur
    const proxies = [
      `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`,
      `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(url)}`
    ];

    for (const proxyUrl of proxies) {
      try {
        const res = await fetch(proxyUrl);
        if (res.ok) {
          const html = await res.text();
          const ogMatch =
            html.match(/<meta\s+property=["']og:video(?::secure_url)?["']\s+content=["']([^"']+\.mp4[^"']*)["']/i) ||
            html.match(/https:\/\/i\.imgur\.com\/([a-zA-Z0-9]{5,12})\.mp4/i);
          if (ogMatch) {
            const extracted = ogMatch[1].startsWith('http')
              ? ogMatch[1]
              : `https://i.imgur.com/${ogMatch[1]}.mp4`;
            return { url: extracted.split('?')[0] };
          }
        }
      } catch {
        // próximo proxy
      }
    }

    if (targetId) {
      return { url: `https://i.imgur.com/${targetId}.mp4` };
    }
  }

  return { url: quick };
}
