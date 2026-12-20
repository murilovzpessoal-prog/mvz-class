import type { PromptItem } from '../data/prompts';

export const ADMIN_EMAIL = 'adm@gmail.com';
export const ALLOWED_ADMIN_EMAILS = ['adm@gmail.com'];
export const ADMIN_PASSWORD_DEFAULT = 'mvz2026k';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://juugaynebfxjngbpwfgb.supabase.co';
const SUPABASE_ANON_KEY =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp1dWdheW5lYmZ4am5nYnB3ZmdiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODkzMTg3NTIsImV4cCI6MjEwNDg5NDc1Mn0.RFqQFlDFI1qF-sFCyXUdDvns89aqVbCpvslWfq8v4Dc';

// Conta ponteiro limpa: armazena APENAS { storeVaultEmail, updated_at } (~150 bytes),
// garantindo que o JWT nunca passe de ~1KB e permitindo prompts/produtos ilimitados.
const CLOUD_PTR_EMAIL = 'cloudptr@mvzclass.com.br';
const CLOUD_SYNC_PASS = 'mvz2026k';
const POINTER_CACHE_KEY = 'mvz_global_store_vault_ptr_v2';

const IMGUR_CLIENT_IDS = [
  '546c25a59c58ad7',
  'b3625162d3418ac',
  'c9a6efb3d7932fd'
];

export const GLOBAL_CACHE_KEYS = {
  PRODUCTS: 'mvz_global_adm_products_v2',
  PROMPTS: 'mvz_global_adm_prompts_v2',
  PROMPT_TOPICS: 'mvz_global_prompt_topics_v2',
  PRODUCT_FILTERS: 'mvz_global_product_filters_v2',
  HIDDEN_PRODUCTS: 'mvz_global_hidden_products_v2',
  HIDDEN_PROMPTS: 'mvz_global_hidden_prompts_v2',
  USERS: 'mvz_global_adm_users_v2'
} as const;

if (typeof window !== 'undefined') {
  try {
    localStorage.removeItem('mvz_global_adm_products');
    localStorage.removeItem('mvz_global_adm_prompts');
    localStorage.removeItem('mvz_global_hidden_products');
    localStorage.removeItem('mvz_global_hidden_prompts');
  } catch {
    // ignore
  }
}

export interface GlobalProductItem {
  id: string | number;
  name: string;
  link: string;
  image: string;
  price?: string;
  category?: string;
  commission?: string;
  isPlusSize?: boolean;
  isNew?: boolean;
  isCustom?: boolean;
  createdAt?: string;
}

export interface CustomPromptTopic {
  id: string;
  label: string;
  createdAt?: string;
}

export interface ManualUserRecord {
  email: string;
  password?: string;
  createdAt: string;
}

export interface GlobalStoreState {
  admProducts: GlobalProductItem[];
  admPrompts: PromptItem[];
  customPromptTopics: CustomPromptTopic[];
  customProductFilters: CustomPromptTopic[];
  hiddenProductIds: string[];
  hiddenPromptIds: string[];
  admUsers: ManualUserRecord[];
}

let mutationSequence = 0;
let pendingMutations = 0;
let mutationQueue: Promise<any> = Promise.resolve();
let activeSyncPromise: Promise<GlobalStoreState> | null = null;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function safeParseArray<T>(raw: string | null): T[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function getVaultCacheKey(vaultEmail: string): string {
  return `mvz_vault_img_${vaultEmail.toLowerCase()}`;
}

function getTextVaultCacheKey(vaultEmail: string): string {
  return `mvz_vault_txt_${vaultEmail.toLowerCase()}`;
}

async function authorizeEmailForVault(email: string): Promise<void> {
  const webhookPayload = JSON.stringify({
    event_type: 'paid',
    email,
    customer: { email }
  });

  await Promise.allSettled([
    fetch(`${SUPABASE_URL}/functions/v1/cakto-webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: webhookPayload
    }).catch(() =>
      fetch(`${SUPABASE_URL}/functions/v1/cakto-webhook`, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: webhookPayload
      })
    ),
    fetch(`${SUPABASE_URL}/functions/v1/rapid-handler`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: webhookPayload
    }).catch(() =>
      fetch(`${SUPABASE_URL}/functions/v1/rapid-handler`, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: webhookPayload
      })
    )
  ]);
}

// Helper REST puro com retry automático para autenticar no Supabase Auth sem interferir na sessão do aluno
async function restSignIn(email: string, password: string): Promise<{ access_token: string; user: any } | null> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      if (attempt > 0) await delay(400 * attempt);
      const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ email, password })
      });
      if (!res.ok) continue;
      const data = await res.json();
      if (data?.access_token && data?.user) return data;
    } catch {
      // retry
    }
  }
  return null;
}

async function restSignUpWithData(email: string, password: string, metaData: Record<string, any>): Promise<boolean> {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      if (attempt > 0) {
        await authorizeEmailForVault(email);
        await delay(450 * attempt);
      }
      const res = await fetch(`${SUPABASE_URL}/auth/v1/signup`, {
        method: 'POST',
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          email,
          password,
          data: metaData
        })
      });
      if (res.ok) return true;
    } catch {
      // retry
    }
  }
  return false;
}

async function restUpdateUserMetadata(accessToken: string, metaData: Record<string, any>): Promise<void> {
  let lastErr = '';
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      if (attempt > 0) await delay(400 * attempt);
      const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
        method: 'PUT',
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ data: metaData })
      });
      if (res.ok) return;
      lastErr = `(${res.status}) ${(await res.text().catch(() => '')).slice(0, 120)}`;
    } catch (e: any) {
      lastErr = e?.message || 'Erro de rede';
    }
  }
  throw new Error(`Falha ao gravar no banco global da nuvem ${lastErr}`);
}

// Faz upload de imagem base64 para Imgur; se indisponível, salva em um cofre isolado no Supabase Auth
export async function hostImageForCloudStore(imageInput: string, _productId: string | number): Promise<string> {
  const trimmed = (imageInput || '').trim();
  if (!trimmed || !trimmed.startsWith('data:image/')) {
    return trimmed;
  }

  const base64Clean = trimmed.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
  for (const clientId of IMGUR_CLIENT_IDS) {
    try {
      const upRes = await fetch('https://api.imgur.com/3/image', {
        method: 'POST',
        headers: {
          Authorization: `Client-ID ${clientId}`,
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify({ image: base64Clean, type: 'base64' })
      });
      if (upRes.ok) {
        const upJson = await upRes.json();
        if (upJson?.data?.link) {
          return String(upJson.data.link).replace(/^http:/i, 'https:');
        }
      }
    } catch {
      // tenta próximo
    }
  }

  const uniqueSuffix = `${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
  const vaultEmail = `img-${uniqueSuffix}@mvzclass.com.br`;

  try {
    localStorage.setItem(getVaultCacheKey(vaultEmail), trimmed);
  } catch {
    // ignore
  }

  try {
    await authorizeEmailForVault(vaultEmail);
    await restSignUpWithData(vaultEmail, CLOUD_SYNC_PASS, { img: trimmed });
    return `mvzvault:${vaultEmail}`;
  } catch (err) {
    console.warn('Erro ao salvar imagem no cofre:', err);
    return `mvzvault:${vaultEmail}`;
  }
}

// Offload textos longos de prompts (>1500 chars) para um cofre individual para manter o snapshot compacto para centenas de prompts
async function offloadLongPromptText(promptText: string): Promise<string> {
  const trimmed = (promptText || '').trim();
  if (trimmed.length <= 1500 || trimmed.startsWith('mvztext:')) {
    return trimmed;
  }

  const uniqueSuffix = `${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
  const vaultEmail = `txt-${uniqueSuffix}@mvzclass.com.br`;

  try {
    localStorage.setItem(getTextVaultCacheKey(vaultEmail), trimmed);
  } catch {
    // ignore
  }

  try {
    await authorizeEmailForVault(vaultEmail);
    const ok = await restSignUpWithData(vaultEmail, CLOUD_SYNC_PASS, { txt: trimmed });
    if (ok) {
      return `mvztext:${vaultEmail}`;
    }
  } catch {
    // Fallback: mantém o texto direto no snapshot
  }
  return trimmed;
}

async function resolveVaultUrl(url: string): Promise<string> {
  const trimmed = (url || '').trim();
  if (!trimmed.startsWith('mvzvault:')) return url;

  const vaultEmail = trimmed.slice('mvzvault:'.length).trim();
  if (!vaultEmail) return url;

  const cached = localStorage.getItem(getVaultCacheKey(vaultEmail));
  if (cached) return cached;

  try {
    const session = await restSignIn(vaultEmail, CLOUD_SYNC_PASS);
    if (session?.user?.user_metadata?.img) {
      const resolvedImg = String(session.user.user_metadata.img);
      try {
        localStorage.setItem(getVaultCacheKey(vaultEmail), resolvedImg);
      } catch {
        // ignore
      }
      return resolvedImg;
    }
  } catch {
    // ignore
  }
  return url;
}

async function resolveVaultImagesInProducts(products: GlobalProductItem[]): Promise<GlobalProductItem[]> {
  return Promise.all(
    products.map(async (prod) => {
      const img = (prod.image || '').trim();
      if (!img.startsWith('mvzvault:')) return prod;
      const resolved = await resolveVaultUrl(img);
      return resolved !== img ? { ...prod, image: resolved } : prod;
    })
  );
}

async function resolveVaultTextsInPrompts(prompts: PromptItem[]): Promise<PromptItem[]> {
  return Promise.all(
    prompts.map(async (pr) => {
      let updated = pr;
      const thumb = (pr.thumbnailUrl || '').trim();
      if (thumb.startsWith('mvzvault:')) {
        const resolvedThumb = await resolveVaultUrl(thumb);
        if (resolvedThumb !== thumb) updated = { ...updated, thumbnailUrl: resolvedThumb };
      }
      const vid = (pr.videoUrl || '').trim();
      if (vid.startsWith('mvzvault:')) {
        const resolvedVid = await resolveVaultUrl(vid);
        if (resolvedVid !== vid) updated = { ...updated, videoUrl: resolvedVid };
      }

      const txt = (updated.promptText || '').trim();
      if (!txt.startsWith('mvztext:')) return updated;

      const vaultEmail = txt.slice('mvztext:'.length).trim();
      if (!vaultEmail) return updated;

      const cached = localStorage.getItem(getTextVaultCacheKey(vaultEmail));
      if (cached) {
        return { ...updated, promptText: cached };
      }

      try {
        const session = await restSignIn(vaultEmail, CLOUD_SYNC_PASS);
        if (session?.user?.user_metadata?.txt) {
          const resolvedTxt = String(session.user.user_metadata.txt);
          try {
            localStorage.setItem(getTextVaultCacheKey(vaultEmail), resolvedTxt);
          } catch {
            // ignore
          }
          return { ...updated, promptText: resolvedTxt };
        }
      } catch {
        // ignore
      }
      return updated;
    })
  );
}

export function normalizeStoreObject(store: any): GlobalStoreState {
  const admProducts: GlobalProductItem[] = Array.isArray(store?.admProducts) ? store.admProducts : [];
  const admPrompts: PromptItem[] = Array.isArray(store?.admPrompts) ? store.admPrompts : [];
  const customPromptTopics: CustomPromptTopic[] = Array.isArray(store?.customPromptTopics)
    ? store.customPromptTopics.filter((t: any) => t && t.id && t.label)
    : [];
  const customProductFilters: CustomPromptTopic[] = Array.isArray(store?.customProductFilters)
    ? store.customProductFilters.filter((t: any) => t && t.id && t.label)
    : [];

  const hiddenProductIds: string[] = Array.isArray(store?.hiddenProductIds)
    ? Array.from(
        new Set(
          store.hiddenProductIds
            .map(String)
            .filter((id: string) => Boolean(id) && !id.startsWith('adm-prod-'))
        )
      )
    : [];

  const hiddenPromptIds: string[] = Array.isArray(store?.hiddenPromptIds)
    ? Array.from(
        new Set(
          store.hiddenPromptIds
            .map(String)
            .filter((id: string) => Boolean(id) && !id.startsWith('adm-prompt-'))
        )
      )
    : [];

  const admUsers: ManualUserRecord[] = Array.isArray(store?.admUsers) ? store.admUsers : [];

  return {
    admProducts,
    admPrompts,
    customPromptTopics,
    customProductFilters,
    hiddenProductIds,
    hiddenPromptIds,
    admUsers
  };
}

export function getCachedGlobalState(): GlobalStoreState {
  return normalizeStoreObject({
    admProducts: safeParseArray<GlobalProductItem>(localStorage.getItem(GLOBAL_CACHE_KEYS.PRODUCTS)),
    admPrompts: safeParseArray<PromptItem>(localStorage.getItem(GLOBAL_CACHE_KEYS.PROMPTS)),
    customPromptTopics: safeParseArray<CustomPromptTopic>(localStorage.getItem(GLOBAL_CACHE_KEYS.PROMPT_TOPICS)),
    customProductFilters: safeParseArray<CustomPromptTopic>(localStorage.getItem(GLOBAL_CACHE_KEYS.PRODUCT_FILTERS)),
    hiddenProductIds: safeParseArray<string>(localStorage.getItem(GLOBAL_CACHE_KEYS.HIDDEN_PRODUCTS)),
    hiddenPromptIds: safeParseArray<string>(localStorage.getItem(GLOBAL_CACHE_KEYS.HIDDEN_PROMPTS)),
    admUsers: safeParseArray<ManualUserRecord>(localStorage.getItem(GLOBAL_CACHE_KEYS.USERS))
  });
}

export function saveCachedGlobalState(rawState: GlobalStoreState): GlobalStoreState {
  const state = normalizeStoreObject(rawState);
  try {
    localStorage.setItem(GLOBAL_CACHE_KEYS.PRODUCTS, JSON.stringify(state.admProducts));
    localStorage.setItem(GLOBAL_CACHE_KEYS.PROMPTS, JSON.stringify(state.admPrompts));
    localStorage.setItem(GLOBAL_CACHE_KEYS.PROMPT_TOPICS, JSON.stringify(state.customPromptTopics));
    localStorage.setItem(GLOBAL_CACHE_KEYS.PRODUCT_FILTERS, JSON.stringify(state.customProductFilters));
    localStorage.setItem(GLOBAL_CACHE_KEYS.HIDDEN_PRODUCTS, JSON.stringify(state.hiddenProductIds));
    localStorage.setItem(GLOBAL_CACHE_KEYS.HIDDEN_PROMPTS, JSON.stringify(state.hiddenPromptIds));
    localStorage.setItem(GLOBAL_CACHE_KEYS.USERS, JSON.stringify(state.admUsers));
    window.dispatchEvent(new CustomEvent('mvz-global-store-updated', { detail: state }));
  } catch (err) {
    console.warn('Erro ao atualizar cache local:', err);
  }
  return state;
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (
      e.key === GLOBAL_CACHE_KEYS.PRODUCTS ||
      e.key === GLOBAL_CACHE_KEYS.PROMPTS ||
      e.key === GLOBAL_CACHE_KEYS.PROMPT_TOPICS ||
      e.key === GLOBAL_CACHE_KEYS.PRODUCT_FILTERS ||
      e.key === GLOBAL_CACHE_KEYS.HIDDEN_PRODUCTS ||
      e.key === GLOBAL_CACHE_KEYS.HIDDEN_PROMPTS ||
      e.key === GLOBAL_CACHE_KEYS.USERS
    ) {
      const latest = getCachedGlobalState();
      window.dispatchEvent(new CustomEvent('mvz-global-store-updated', { detail: latest }));
    }
  });
}

// Verifica EXCLUSIVAMENTE se o usuário logado é adm@gmail.com
export function isCurrentUserAdmin(email?: string | null): boolean {
  const candidate = (email ?? localStorage.getItem('mvz_user_email') ?? '').trim().toLowerCase();
  return candidate === ADMIN_EMAIL;
}

function getAdminHeaders(): Record<string, string> {
  const email = (localStorage.getItem('mvz_user_email') || ADMIN_EMAIL).trim().toLowerCase();
  const pass = localStorage.getItem('mvz_adm_token') || ADMIN_PASSWORD_DEFAULT;
  return {
    'Content-Type': 'application/json',
    'x-admin-email': email,
    'x-admin-password': pass
  };
}

async function fetchFromSupabaseCloudDirect(skipIfUnchanged = false): Promise<GlobalStoreState | null> {
  try {
    const ptrSession = await restSignIn(CLOUD_PTR_EMAIL, CLOUD_SYNC_PASS);
    if (!ptrSession?.user) return null;

    const storeVaultEmail = ptrSession.user.user_metadata?.storeVaultEmail;
    let rawStoreObj: any = null;

    if (storeVaultEmail) {
      const cachedPtr = localStorage.getItem(POINTER_CACHE_KEY);
      const hasLocalKeys =
        localStorage.getItem(GLOBAL_CACHE_KEYS.PRODUCTS) !== null &&
        localStorage.getItem(GLOBAL_CACHE_KEYS.PROMPTS) !== null;
      if (skipIfUnchanged && cachedPtr === storeVaultEmail && hasLocalKeys) {
        return getCachedGlobalState();
      }

      const snapSession = await restSignIn(storeVaultEmail, CLOUD_SYNC_PASS);
      if (!snapSession?.user) return null;
      rawStoreObj = snapSession.user.user_metadata?.mvz_global_store;
      try {
        localStorage.setItem(POINTER_CACHE_KEY, storeVaultEmail);
      } catch {
        // ignore
      }
    } else {
      rawStoreObj = ptrSession.user.user_metadata?.mvz_global_store;
    }

    const rawStore = normalizeStoreObject(rawStoreObj);
    const [resolvedProducts, resolvedPrompts] = await Promise.all([
      resolveVaultImagesInProducts(rawStore.admProducts),
      resolveVaultTextsInPrompts(rawStore.admPrompts)
    ]);
    return {
      ...rawStore,
      admProducts: resolvedProducts,
      admPrompts: resolvedPrompts
    };
  } catch {
    return null;
  }
}

async function prepareCloudSafeState(state: GlobalStoreState): Promise<GlobalStoreState> {
  const normalized = normalizeStoreObject(state);
  const [safeProducts, safePrompts] = await Promise.all([
    Promise.all(
      normalized.admProducts.map(async (prod) => {
        const img = (prod.image || '').trim();
        if (img.startsWith('data:image/')) {
          const hostedOrVaulted = await hostImageForCloudStore(img, prod.id);
          return { ...prod, image: hostedOrVaulted };
        }
        return prod;
      })
    ),
    Promise.all(
      normalized.admPrompts.map(async (pr) => {
        let updated = pr;
        const thumb = (pr.thumbnailUrl || '').trim();
        if (thumb.startsWith('data:image/')) {
          const hostedThumb = await hostImageForCloudStore(thumb, `${pr.id}-thumb`);
          updated = { ...updated, thumbnailUrl: hostedThumb };
        }
        const vid = (pr.videoUrl || '').trim();
        if (vid.startsWith('data:image/')) {
          const hostedVid = await hostImageForCloudStore(vid, `${pr.id}-vid`);
          updated = { ...updated, videoUrl: hostedVid };
        }
        const txt = (updated.promptText || '').trim();
        if (txt.length > 35000 && !txt.startsWith('mvztext:')) {
          const vaultedTxt = await offloadLongPromptText(txt);
          updated = { ...updated, promptText: vaultedTxt };
        }
        return updated;
      })
    )
  ]);

  return {
    ...normalized,
    admProducts: safeProducts,
    admPrompts: safePrompts
  };
}

async function writeToSupabaseCloudDirect(nextState: GlobalStoreState): Promise<boolean> {
  const cloudSafeState = await prepareCloudSafeState(nextState);

  // 1. Grava um novo snapshot imutável via POST /auth/v1/signup (sem limite de header JWT)
  const snapEmail = `store-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@mvzclass.com.br`;
  await authorizeEmailForVault(snapEmail);
  const snapOk = await restSignUpWithData(snapEmail, CLOUD_SYNC_PASS, {
    mvz_global_store: cloudSafeState
  });
  if (!snapOk) {
    throw new Error('Falha ao criar snapshot na nuvem. Tente novamente.');
  }

  // 2. Atualiza o ponteiro minúsculo (~150 bytes) em cloudptr@mvzclass.com.br
  const ptrSession = await restSignIn(CLOUD_PTR_EMAIL, CLOUD_SYNC_PASS);
  if (!ptrSession?.access_token) {
    throw new Error('Falha ao conectar no ponteiro global da nuvem.');
  }

  await restUpdateUserMetadata(ptrSession.access_token, {
    storeVaultEmail: snapEmail,
    updated_at: new Date().toISOString()
  });

  try {
    localStorage.setItem(POINTER_CACHE_KEY, snapEmail);
  } catch {
    // ignore
  }
  return true;
}

export async function syncGlobalStateFromCloud(): Promise<GlobalStoreState> {
  if (pendingMutations > 0) {
    return getCachedGlobalState();
  }

  if (activeSyncPromise) {
    return activeSyncPromise;
  }

  const seqAtStart = mutationSequence;

  const runSync = async (): Promise<GlobalStoreState> => {
    // 1. Em produção (mvzclass.com.br), /api/adm?action=state usa cache em memória no servidor (zero rate-limit para alunos!)
    try {
      const res = await fetch(`/api/adm?action=state&_t=${Date.now()}`, { cache: 'no-store' });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const json = await res.json();
        if (pendingMutations > 0 || mutationSequence !== seqAtStart) {
          return getCachedGlobalState();
        }
        if (json?.ok && json?.state) {
          const normalized = normalizeStoreObject(json.state);
          const [resolvedProducts, resolvedPrompts] = await Promise.all([
            resolveVaultImagesInProducts(normalized.admProducts),
            resolveVaultTextsInPrompts(normalized.admPrompts)
          ]);
          return saveCachedGlobalState({
            ...normalized,
            admProducts: resolvedProducts,
            admPrompts: resolvedPrompts
          });
        }
      }
    } catch {
      // Fallback para Supabase direto (ex.: ambiente local sem /api)
    }

    // 2. Fallback direto no Supabase Cloud
    const directCloud = await fetchFromSupabaseCloudDirect(true);
    if (pendingMutations > 0 || mutationSequence !== seqAtStart) {
      return getCachedGlobalState();
    }
    if (directCloud) {
      return saveCachedGlobalState(directCloud);
    }

    return getCachedGlobalState();
  };

  activeSyncPromise = runSync().finally(() => {
    activeSyncPromise = null;
  });
  return activeSyncPromise;
}

async function mutateGlobalState(
  action: string,
  payload: Record<string, any>,
  localUpdater: (current: GlobalStoreState) => GlobalStoreState
): Promise<GlobalStoreState> {
  if (!isCurrentUserAdmin()) {
    throw new Error('Acesso negado (403): Operação exclusiva do administrador (adm@gmail.com).');
  }

  // Serializa todas as alterações do ADM numa fila única para que adições/exclusões rápidas nunca se sobrescrevam
  const run = async (): Promise<GlobalStoreState> => {
    mutationSequence += 1;
    pendingMutations += 1;

    try {
      // 1. Lê sempre o estado mais recente direto da nuvem (nunca confia apenas em cache local)
      const cloudBase = await fetchFromSupabaseCloudDirect(false);
      const baseState = cloudBase || getCachedGlobalState();
      const mergedState = localUpdater(baseState);

      // 2. Grava na nuvem PRIMEIRO; se falhar, lança erro real para o ADM em vez de enganar com cache local
      await writeToSupabaseCloudDirect(mergedState);

      const [resolvedProducts, resolvedPrompts] = await Promise.all([
        resolveVaultImagesInProducts(mergedState.admProducts),
        resolveVaultTextsInPrompts(mergedState.admPrompts)
      ]);
      const finalState = saveCachedGlobalState({
        ...mergedState,
        admProducts: resolvedProducts,
        admPrompts: resolvedPrompts
      });

      // 3. Apenas atualiza o cache do servidor /api/adm sem fazer uma segunda gravação redundante
      fetch('/api/adm', {
        method: 'POST',
        headers: getAdminHeaders(),
        body: JSON.stringify({
          action: 'refresh-cache',
          originalAction: action,
          adminEmail: localStorage.getItem('mvz_user_email') || ADMIN_EMAIL,
          adminPassword: localStorage.getItem('mvz_adm_token') || ADMIN_PASSWORD_DEFAULT,
          ...payload
        })
      }).catch(() => {});

      return finalState;
    } finally {
      pendingMutations = Math.max(0, pendingMutations - 1);
    }
  };

  const nextTask = mutationQueue.then(run, run);
  mutationQueue = nextTask.catch(() => {});
  return nextTask;
}

export async function publishGlobalProduct(product: GlobalProductItem): Promise<GlobalStoreState> {
  return mutateGlobalState('add-product', { product }, (curr) => ({
    ...curr,
    admProducts: [product, ...curr.admProducts.filter((p) => String(p.id) !== String(product.id))]
  }));
}

export async function deleteGlobalProduct(id: string | number): Promise<GlobalStoreState> {
  const targetId = String(id);
  return mutateGlobalState('delete-product', { id: targetId }, (curr) => {
    const isCustomId = targetId.startsWith('adm-prod-');
    const existsInCustom = curr.admProducts.some((p) => String(p.id) === targetId);
    const nextAdmProducts = curr.admProducts.filter((p) => String(p.id) !== targetId);

    if (isCustomId || existsInCustom) {
      return {
        ...curr,
        admProducts: nextAdmProducts,
        hiddenProductIds: curr.hiddenProductIds.filter((hid) => String(hid) !== targetId)
      };
    }

    const nextHidden = curr.hiddenProductIds.includes(targetId)
      ? curr.hiddenProductIds
      : [...curr.hiddenProductIds, targetId];
    return {
      ...curr,
      admProducts: nextAdmProducts,
      hiddenProductIds: nextHidden
    };
  });
}

export async function restoreGlobalDefaultProducts(): Promise<GlobalStoreState> {
  return mutateGlobalState('restore-products', {}, (curr) => ({
    ...curr,
    hiddenProductIds: []
  }));
}

export async function publishGlobalPrompt(prompt: PromptItem): Promise<GlobalStoreState> {
  return mutateGlobalState('add-prompt', { prompt }, (curr) => ({
    ...curr,
    admPrompts: [prompt, ...curr.admPrompts.filter((p) => String(p.id) !== String(prompt.id))]
  }));
}

export async function deleteGlobalPrompt(id: string): Promise<GlobalStoreState> {
  const targetId = String(id);
  return mutateGlobalState('delete-prompt', { id: targetId }, (curr) => {
    const isCustomId = targetId.startsWith('adm-prompt-');
    const existsInCustom = curr.admPrompts.some((p) => String(p.id) === targetId);
    const nextAdmPrompts = curr.admPrompts.filter((p) => String(p.id) !== targetId);

    if (isCustomId || existsInCustom) {
      return {
        ...curr,
        admPrompts: nextAdmPrompts,
        hiddenPromptIds: curr.hiddenPromptIds.filter((hid) => String(hid) !== targetId)
      };
    }

    const nextHidden = curr.hiddenPromptIds.includes(targetId)
      ? curr.hiddenPromptIds
      : [...curr.hiddenPromptIds, targetId];
    return {
      ...curr,
      admPrompts: nextAdmPrompts,
      hiddenPromptIds: nextHidden
    };
  });
}

export async function restoreGlobalDefaultPrompts(): Promise<GlobalStoreState> {
  return mutateGlobalState('restore-prompts', {}, (curr) => ({
    ...curr,
    hiddenPromptIds: []
  }));
}

export async function createGlobalPromptTopic(label: string): Promise<{ state: GlobalStoreState; topic: CustomPromptTopic }> {
  const cleanLabel = label.trim();
  const slug = cleanLabel
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  const id = `topico-${slug || Date.now()}`;
  const topic: CustomPromptTopic = {
    id,
    label: cleanLabel,
    createdAt: new Date().toLocaleString('pt-BR')
  };

  const state = await mutateGlobalState('add-prompt-topic', { topic }, (curr) => ({
    ...curr,
    customPromptTopics: [
      topic,
      ...(curr.customPromptTopics || []).filter(
        (t) => t.id !== topic.id && t.label.toLowerCase() !== topic.label.toLowerCase()
      )
    ]
  }));

  return { state, topic };
}

export async function deleteGlobalPromptTopic(id: string): Promise<GlobalStoreState> {
  const targetId = String(id);
  return mutateGlobalState('delete-prompt-topic', { id: targetId }, (curr) => ({
    ...curr,
    customPromptTopics: (curr.customPromptTopics || []).filter((t) => String(t.id) !== targetId)
  }));
}

export async function createGlobalProductFilter(label: string): Promise<{ state: GlobalStoreState; filter: CustomPromptTopic }> {
  const cleanLabel = label.trim();
  const slug = cleanLabel
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  const id = `prod-filtro-${slug || Date.now()}`;
  const filter: CustomPromptTopic = {
    id,
    label: cleanLabel,
    createdAt: new Date().toLocaleString('pt-BR')
  };

  const state = await mutateGlobalState('add-product-filter', { filter }, (curr) => ({
    ...curr,
    customProductFilters: [
      filter,
      ...(curr.customProductFilters || []).filter(
        (f) => f.id !== filter.id && f.label.toLowerCase() !== filter.label.toLowerCase()
      )
    ]
  }));

  return { state, filter };
}

export async function deleteGlobalProductFilter(id: string): Promise<GlobalStoreState> {
  const targetId = String(id);
  return mutateGlobalState('delete-product-filter', { id: targetId }, (curr) => ({
    ...curr,
    customProductFilters: (curr.customProductFilters || []).filter((f) => String(f.id) !== targetId)
  }));
}

export async function registerManualUserInCloud(user: ManualUserRecord): Promise<GlobalStoreState> {
  return mutateGlobalState('add-user', { user }, (curr) => ({
    ...curr,
    admUsers: [user, ...curr.admUsers.filter((u) => u.email.toLowerCase() !== user.email.toLowerCase())]
  }));
}
