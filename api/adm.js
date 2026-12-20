import { createClient } from '@supabase/supabase-js';
import fs from 'fs';

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || 'https://juugaynebfxjngbpwfgb.supabase.co';
const SUPABASE_ANON_KEY =
  process.env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp1dWdheW5lYmZ4am5nYnB3ZmdiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODkzMTg3NTIsImV4cCI6MjEwNDg5NDc1Mn0.RFqQFlDFI1qF-sFCyXUdDvns89aqVbCpvslWfq8v4Dc';

const ALLOWED_ADMINS = ['adm@gmail.com'];
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'mvz2026k';
const CLOUD_SYNC_EMAIL = 'cloudptr2@mvzclass.com.br';
const CLOUD_SYNC_PASS = 'mvz2026k';
const LOCAL_FALLBACK_FILE = '/tmp/mvz_global_store_cache_v4.json';

const IMGUR_CLIENT_IDS = [
  '546c25a59c58ad7',
  'b3625162d3418ac',
  'c9a6efb3d7932fd'
];

function createIsolatedClient() {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });
}

function readLocalFileStore() {
  try {
    if (fs.existsSync(LOCAL_FALLBACK_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(LOCAL_FALLBACK_FILE, 'utf8'));
      return {
        admProducts: Array.isArray(parsed.admProducts) ? parsed.admProducts : [],
        admPrompts: Array.isArray(parsed.admPrompts) ? parsed.admPrompts : [],
        customPromptTopics: Array.isArray(parsed.customPromptTopics) ? parsed.customPromptTopics : [],
        customProductFilters: Array.isArray(parsed.customProductFilters) ? parsed.customProductFilters : [],
        hiddenProductIds: Array.isArray(parsed.hiddenProductIds) ? parsed.hiddenProductIds : [],
        hiddenPromptIds: Array.isArray(parsed.hiddenPromptIds) ? parsed.hiddenPromptIds : [],
        admUsers: Array.isArray(parsed.admUsers) ? parsed.admUsers : []
      };
    }
  } catch {
    // ignore
  }
  return {
    admProducts: [],
    admPrompts: [],
    customPromptTopics: [],
    customProductFilters: [],
    hiddenProductIds: [],
    hiddenPromptIds: [],
    admUsers: []
  };
}

function writeLocalFileStore(store) {
  try {
    fs.writeFileSync(LOCAL_FALLBACK_FILE, JSON.stringify(store, null, 2), 'utf8');
  } catch {
    // ignore
  }
}

function isAdminAuthorized(req, body = {}) {
  const headerEmail = (req.headers['x-admin-email'] || '').toString().trim().toLowerCase();
  const headerPass = (req.headers['x-admin-password'] || '').toString();
  const bodyEmail = (body.adminEmail || '').toString().trim().toLowerCase();
  const bodyPass = (body.adminPassword || '').toString();

  const email = headerEmail || bodyEmail;
  const pass = headerPass || bodyPass;

  if (!ALLOWED_ADMINS.includes(email)) return false;
  if (email === 'adm@gmail.com' && pass !== ADMIN_PASSWORD) return false;
  return Boolean(pass);
}

export async function resolveVideoUrlServer(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return { url: '', error: 'Informe uma URL de vídeo válida.' };
  }

  let url = rawUrl.trim();
  if (!/^https?:\/\//i.test(url)) {
    url = 'https://' + url;
  }

  if (/\.(jpe?g|png|webp|avif|svg)(\?.*)?$/i.test(url)) {
    return {
      url: '',
      error: 'Este link é de uma imagem estática. Cole o link de um vídeo (.mp4) ou post de vídeo do Imgur.'
    };
  }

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
    return { url: dlUrl };
  }

  const driveMatch = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i);
  if (driveMatch && driveMatch[1]) {
    return { url: `https://drive.google.com/uc?export=download&id=${driveMatch[1]}` };
  }

  if (/i\.imgur\.com/i.test(url)) {
    if (/\.mp4(\?.*)?$/i.test(url)) {
      return { url: url.replace(/^http:/i, 'https:') };
    }
    if (/\.gifv?(\?.*)?$/i.test(url)) {
      return { url: url.replace(/\.gifv?(\?.*)?$/i, '.mp4').replace(/^http:/i, 'https:') };
    }
    const directMatch = url.match(/i\.imgur\.com\/([a-zA-Z0-9]+)$/i);
    if (directMatch && directMatch[1]) {
      return { url: `https://i.imgur.com/${directMatch[1]}.mp4` };
    }
  }

  if (/imgur\.com/i.test(url)) {
    const albumMatch = url.match(/imgur\.com\/(?:a|gallery|t\/[^/]+)\/([a-zA-Z0-9]+)/i);
    const singleMatch = !albumMatch ? url.match(/imgur\.com\/([a-zA-Z0-9]{5,12})(?:[/?#]|$)/i) : null;

    if (singleMatch && singleMatch[1]) {
      return { url: `https://i.imgur.com/${singleMatch[1]}.mp4` };
    }

    const targetId = albumMatch ? albumMatch[1] : null;
    let networkAvailable = false;

    if (targetId) {
      for (const clientId of IMGUR_CLIENT_IDS) {
        try {
          const endpoint = `https://api.imgur.com/3/album/${targetId}`;
          const apiRes = await fetch(endpoint, {
            headers: {
              Authorization: `Client-ID ${clientId}`,
              Accept: 'application/json'
            }
          });
          networkAvailable = true;
          if (apiRes.ok) {
            const json = await apiRes.json();
            const data = json?.data;
            const media = Array.isArray(data?.images) ? data.images[0] : data;
            if (media) {
              if (media.mp4) {
                return { url: media.mp4.replace(/^http:/i, 'https:') };
              }
              if (media.id) {
                return { url: `https://i.imgur.com/${media.id}.mp4` };
              }
            }
          }
        } catch {
          // continue
        }
      }
    }

    try {
      const pageRes = await fetch(url, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml'
        }
      });
      networkAvailable = true;
      if (pageRes.ok) {
        const html = await pageRes.text();
        const ogVideo =
          html.match(/<meta\s+property=["']og:video(?::secure_url)?["']\s+content=["']([^"']+\.mp4[^"']*)["']/i) ||
          html.match(/content=["'](https:\/\/i\.imgur\.com\/[a-zA-Z0-9]+\.mp4[^"']*)["']/i) ||
          html.match(/https:\/\/i\.imgur\.com\/([a-zA-Z0-9]{5,12})\.mp4/i);

        if (ogVideo) {
          const found = ogVideo[1].startsWith('http')
            ? ogVideo[1]
            : `https://i.imgur.com/${ogVideo[1]}.mp4`;
          return { url: found.split('?')[0] };
        }
      }
    } catch {
      // continue
    }

    // Se o servidor local estava sem internet (sandbox), sinaliza para o frontend resolver no navegador
    if (!networkAvailable && targetId) {
      return { url: '', fallbackClient: true };
    }

    return {
      url: '',
      error:
        'Não foi possível extrair um vídeo .mp4 deste álbum do Imgur. Copie o link direto https://i.imgur.com/ID.mp4.'
    };
  }

  return { url };
}

let memoryCacheStore = null;
let memoryCacheAt = 0;
const MEMORY_CACHE_TTL_MS = 8000;

async function authorizeEmailForVault(email) {
  const payload = JSON.stringify({ event_type: 'paid', email, customer: { email } });
  await Promise.allSettled([
    fetch(`${SUPABASE_URL}/functions/v1/cakto-webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload
    }),
    fetch(`${SUPABASE_URL}/functions/v1/rapid-handler`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload
    })
  ]);
}

async function readCloudStore(forceFresh = false) {
  if (!forceFresh && memoryCacheStore && Date.now() - memoryCacheAt < MEMORY_CACHE_TTL_MS) {
    return memoryCacheStore;
  }
  const localStore = readLocalFileStore();
  try {
    const ptrRes = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ email: CLOUD_SYNC_EMAIL, password: CLOUD_SYNC_PASS })
    });

    if (!ptrRes.ok) {
      return memoryCacheStore || localStore;
    }
    const ptrData = await ptrRes.json();

    let store = ptrData.user?.user_metadata?.mvz_global_store || {};
    const snapEmail = ptrData.user?.user_metadata?.storeVaultEmail;
    if (snapEmail) {
      const snapRes = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ email: snapEmail, password: CLOUD_SYNC_PASS })
      });
      if (snapRes.ok) {
        const snapData = await snapRes.json();
        if (snapData?.user?.user_metadata?.mvz_global_store) {
          store = snapData.user.user_metadata.mvz_global_store;
        }
      }
    }
    const cloudStore = {
      admProducts: Array.isArray(store.admProducts) ? store.admProducts : [],
      admPrompts: Array.isArray(store.admPrompts) ? store.admPrompts : [],
      customPromptTopics: Array.isArray(store.customPromptTopics) ? store.customPromptTopics : [],
      customProductFilters: Array.isArray(store.customProductFilters) ? store.customProductFilters : [],
      hiddenProductIds: Array.isArray(store.hiddenProductIds) ? store.hiddenProductIds : [],
      hiddenPromptIds: Array.isArray(store.hiddenPromptIds) ? store.hiddenPromptIds : [],
      admUsers: Array.isArray(store.admUsers) ? store.admUsers : []
    };
    memoryCacheStore = cloudStore;
    memoryCacheAt = Date.now();
    writeLocalFileStore(cloudStore);
    return cloudStore;
  } catch {
    return memoryCacheStore || localStore;
  }
}

async function writeCloudStore(nextStore) {
  memoryCacheStore = nextStore;
  memoryCacheAt = Date.now();
  writeLocalFileStore(nextStore);
  try {
    const snapEmail = `store-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@mvzclass.com.br`;
    await authorizeEmailForVault(snapEmail);

    let snapOk = false;
    for (let attempt = 0; attempt < 4; attempt++) {
      if (attempt > 0) {
        await authorizeEmailForVault(snapEmail);
        await new Promise((r) => setTimeout(r, 400 * attempt));
      }
      const su = await fetch(`${SUPABASE_URL}/auth/v1/signup`, {
        method: 'POST',
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          email: snapEmail,
          password: CLOUD_SYNC_PASS,
          data: { mvz_global_store: nextStore }
        })
      });
      if (su.ok) {
        snapOk = true;
        break;
      }
    }

    if (snapOk) {
      const ptrRes = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ email: CLOUD_SYNC_EMAIL, password: CLOUD_SYNC_PASS })
      });
      if (ptrRes.ok) {
        const ptrData = await ptrRes.json();
        if (ptrData?.access_token) {
          await fetch(`${SUPABASE_URL}/auth/v1/user`, {
            method: 'PUT',
            headers: {
              apikey: SUPABASE_ANON_KEY,
              Authorization: `Bearer ${ptrData.access_token}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              data: {
                storeVaultEmail: snapEmail,
                updated_at: new Date().toISOString()
              }
            })
          });
        }
      }
    }
  } catch {
    // Fallback local já persistido
  }
  return nextStore;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-admin-email, x-admin-password, Authorization');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  try {
    const action = req.query?.action || req.body?.action || 'state';

    if (action === 'resolve-video') {
      const targetUrl = req.query?.url || req.body?.url || '';
      const resolved = await resolveVideoUrlServer(targetUrl);
      if (resolved.fallbackClient) {
        return res.status(200).json({ ok: false, fallbackClient: true });
      }
      if (resolved.error) {
        return res.status(400).json({ ok: false, error: resolved.error });
      }
      return res.status(200).json({ ok: true, videoUrl: resolved.url });
    }

    if (req.method === 'GET' && action === 'state') {
      const state = await readCloudStore(false);
      return res.status(200).json({ ok: true, state });
    }

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};

    if (action === 'refresh-cache') {
      memoryCacheStore = null;
      memoryCacheAt = 0;
      const fresh = await readCloudStore(true);
      return res.status(200).json({ ok: true, state: fresh });
    }

    if (!isAdminAuthorized(req, body)) {
      return res.status(403).json({
        ok: false,
        error: 'Acesso negado (403): Apenas o administrador oficial (adm@gmail.com) pode executar esta operação.'
      });
    }

    const current = await readCloudStore(true);

    if (action === 'add-product') {
      const product = body.product;
      if (!product || !product.name || !product.link || !product.image) {
        return res.status(400).json({ ok: false, error: 'Dados do produto incompletos.' });
      }
      current.admProducts = [product, ...current.admProducts.filter((p) => String(p.id) !== String(product.id))];
      await writeCloudStore(current);
      return res.status(200).json({ ok: true, state: current });
    }

    if (action === 'delete-product') {
      const targetId = String(body.id);
      const isCustomId = targetId.startsWith('adm-prod-');
      const isCustom = isCustomId || current.admProducts.some((p) => String(p.id) === targetId);
      current.admProducts = current.admProducts.filter((p) => String(p.id) !== targetId);
      if (isCustom) {
        current.hiddenProductIds = current.hiddenProductIds.filter((id) => String(id) !== targetId);
      } else if (!current.hiddenProductIds.map(String).includes(targetId)) {
        current.hiddenProductIds = [...current.hiddenProductIds, targetId];
      }
      await writeCloudStore(current);
      return res.status(200).json({ ok: true, state: current });
    }

    if (action === 'restore-products') {
      current.hiddenProductIds = [];
      await writeCloudStore(current);
      return res.status(200).json({ ok: true, state: current });
    }

    if (action === 'add-prompt') {
      const prompt = body.prompt;
      if (!prompt || !prompt.title || (!prompt.videoUrl && !prompt.thumbnailUrl)) {
        return res.status(400).json({ ok: false, error: 'Preencha mídia (vídeo ou imagem) e nome.' });
      }
      let cleanPrompt = { ...prompt };
      if (prompt.videoUrl && !prompt.isDownloadOnly && !String(prompt.videoUrl).startsWith('data:image/') && !String(prompt.videoUrl).startsWith('mvzvault:')) {
        const resolved = await resolveVideoUrlServer(prompt.videoUrl);
        if (resolved.error) {
          return res.status(400).json({ ok: false, error: resolved.error });
        }
        cleanPrompt.videoUrl = resolved.url || prompt.videoUrl;
      }
      current.admPrompts = [cleanPrompt, ...current.admPrompts.filter((p) => String(p.id) !== String(cleanPrompt.id))];
      await writeCloudStore(current);
      return res.status(200).json({ ok: true, state: current, prompt: cleanPrompt });
    }

    if (action === 'delete-prompt') {
      const targetId = String(body.id);
      const isCustomId = targetId.startsWith('adm-prompt-');
      const isCustom = isCustomId || current.admPrompts.some((p) => String(p.id) === targetId);
      current.admPrompts = current.admPrompts.filter((p) => String(p.id) !== targetId);
      if (isCustom) {
        current.hiddenPromptIds = current.hiddenPromptIds.filter((id) => String(id) !== targetId);
      } else if (!current.hiddenPromptIds.map(String).includes(targetId)) {
        current.hiddenPromptIds = [...current.hiddenPromptIds, targetId];
      }
      await writeCloudStore(current);
      return res.status(200).json({ ok: true, state: current });
    }

    if (action === 'restore-prompts') {
      current.hiddenPromptIds = [];
      await writeCloudStore(current);
      return res.status(200).json({ ok: true, state: current });
    }

    if (action === 'add-prompt-topic') {
      const topic = body.topic;
      if (!topic || !topic.id || !topic.label) {
        return res.status(400).json({ ok: false, error: 'Tópico inválido.' });
      }
      current.customPromptTopics = [
        topic,
        ...(current.customPromptTopics || []).filter((t) => String(t.id) !== String(topic.id))
      ];
      await writeCloudStore(current);
      return res.status(200).json({ ok: true, state: current });
    }

    if (action === 'delete-prompt-topic') {
      const targetId = String(body.id);
      current.customPromptTopics = (current.customPromptTopics || []).filter((t) => String(t.id) !== targetId);
      await writeCloudStore(current);
      return res.status(200).json({ ok: true, state: current });
    }

    if (action === 'add-product-filter') {
      const filter = body.filter;
      if (!filter || !filter.id || !filter.label) {
        return res.status(400).json({ ok: false, error: 'Filtro inválido.' });
      }
      current.customProductFilters = [
        filter,
        ...(current.customProductFilters || []).filter((f) => String(f.id) !== String(filter.id))
      ];
      await writeCloudStore(current);
      return res.status(200).json({ ok: true, state: current });
    }

    if (action === 'delete-product-filter') {
      const targetId = String(body.id);
      current.customProductFilters = (current.customProductFilters || []).filter((f) => String(f.id) !== targetId);
      await writeCloudStore(current);
      return res.status(200).json({ ok: true, state: current });
    }

    if (action === 'add-user') {
      const userRecord = body.user;
      if (!userRecord || !userRecord.email) {
        return res.status(400).json({ ok: false, error: 'E-mail inválido.' });
      }
      current.admUsers = [
        userRecord,
        ...current.admUsers.filter((u) => u.email.toLowerCase() !== userRecord.email.toLowerCase())
      ];
      await writeCloudStore(current);
      return res.status(200).json({ ok: true, state: current });
    }

    return res.status(400).json({ ok: false, error: 'Ação desconhecida.' });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || 'Erro interno no servidor.' });
  }
}
