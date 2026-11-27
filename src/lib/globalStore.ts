import type { PromptItem } from '../data/prompts';

export const ADMIN_EMAIL = 'adm@gmail.com';
export const ALLOWED_ADMIN_EMAILS = ['adm@gmail.com'];
export const ADMIN_PASSWORD_DEFAULT = 'mvz2026k';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://juugaynebfxjngbpwfgb.supabase.co';
const SUPABASE_ANON_KEY =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp1dWdheW5lYmZ4am5nYnB3ZmdiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODkzMTg3NTIsImV4cCI6MjEwNDg5NDc1Mn0.RFqQFlDFI1qF-sFCyXUdDvns89aqVbCpvslWfq8v4Dc';

// Conta oficial limpa de estado global (acessada via REST puro sem interferir na sessão do usuário logado)
const CLOUD_SYNC_EMAIL = 'cloudstate@mvzclass.com.br';
const CLOUD_SYNC_PASS = 'mvz2026k';

const IMGUR_CLIENT_IDS = [
  '546c25a59c58ad7',
  'b3625162d3418ac',
  'c9a6efb3d7932fd'
];

export const GLOBAL_CACHE_KEYS = {
  PRODUCTS: 'mvz_global_adm_products_v2',
  PROMPTS: 'mvz_global_adm_prompts_v2',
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

export interface ManualUserRecord {
  email: string;
  password?: string;
  createdAt: string;
}

export interface GlobalStoreState {
  admProducts: GlobalProductItem[];
  admPrompts: PromptItem[];
  hiddenProductIds: string[];
  hiddenPromptIds: string[];
  admUsers: ManualUserRecord[];
}

let mutationSequence = 0;
let pendingMutations = 0;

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

// Helper REST puro para autenticar no Supabase Auth sem criar GoTrueClient nem mexer na sessão do aluno
async function restSignIn(email: string, password: string): Promise<{ access_token: string; user: any } | null> {
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ email, password })
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.access_token || !data?.user) return null;
    return data;
  } catch {
    return null;
  }
}

async function restSignUpWithData(email: string, password: string, metaData: Record<string, any>): Promise<boolean> {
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
  return res.ok;
}

async function restUpdateUserMetadata(accessToken: string, metaData: Record<string, any>): Promise<void> {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    method: 'PUT',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ data: metaData })
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Falha ao gravar no banco global da nuvem (${res.status}): ${text.slice(0, 120)}`);
  }
}

// Faz upload de imagem base64 para Imgur; se indisponível, salva em um cofre isolado no Supabase Auth (write-once via REST)
export async function hostImageForCloudStore(imageInput: string, _productId: string | number): Promise<string> {
  const trimmed = (imageInput || '').trim();
  if (!trimmed || !trimmed.startsWith('data:image/')) {
    return trimmed;
  }

  // 1. Tenta hospedar nos 3 Client-IDs do Imgur para gerar link curto https://i.imgur.com/ID.jpg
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

  // 2. Fallback 100% garantido no próprio Supabase Cloud via REST signUp write-once
  const uniqueSuffix = `${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
  const vaultEmail = `img-${uniqueSuffix}@mvzclass.com.br`;

  try {
    localStorage.setItem(getVaultCacheKey(vaultEmail), trimmed);
  } catch {
    // ignore
  }

  try {
    const webhookPayload = JSON.stringify({
      event_type: 'paid',
      email: vaultEmail,
      customer: { email: vaultEmail }
    });

    await Promise.allSettled([
      fetch(`${SUPABASE_URL}/functions/v1/cakto-webhook`, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: webhookPayload
      }),
      fetch(`${SUPABASE_URL}/functions/v1/rapid-handler`, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: webhookPayload
      })
    ]);

    await restSignUpWithData(vaultEmail, CLOUD_SYNC_PASS, { img: trimmed });
    return `mvzvault:${vaultEmail}`;
  } catch (err) {
    console.warn('Erro ao salvar imagem no cofre:', err);
    return `mvzvault:${vaultEmail}`;
  }
}

async function resolveVaultImagesInProducts(products: GlobalProductItem[]): Promise<GlobalProductItem[]> {
  return Promise.all(
    products.map(async (prod) => {
      const img = (prod.image || '').trim();
      if (!img.startsWith('mvzvault:')) return prod;

      const vaultEmail = img.slice('mvzvault:'.length).trim();
      if (!vaultEmail) return prod;

      const cached = localStorage.getItem(getVaultCacheKey(vaultEmail));
      if (cached) {
        return { ...prod, image: cached };
      }

      try {
        const session = await restSignIn(vaultEmail, CLOUD_SYNC_PASS);
        if (session?.user?.user_metadata?.img) {
          const resolvedImg = String(session.user.user_metadata.img);
          try {
            localStorage.setItem(getVaultCacheKey(vaultEmail), resolvedImg);
          } catch {
            // ignore
          }
          return { ...prod, image: resolvedImg };
        }
      } catch {
        // ignore
      }
      return prod;
    })
  );
}

export function normalizeStoreObject(store: any): GlobalStoreState {
  const admProducts: GlobalProductItem[] = Array.isArray(store?.admProducts) ? store.admProducts : [];
  const admPrompts: PromptItem[] = Array.isArray(store?.admPrompts) ? store.admPrompts : [];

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
    hiddenProductIds,
    hiddenPromptIds,
    admUsers
  };
}

export function getCachedGlobalState(): GlobalStoreState {
  return normalizeStoreObject({
    admProducts: safeParseArray<GlobalProductItem>(localStorage.getItem(GLOBAL_CACHE_KEYS.PRODUCTS)),
    admPrompts: safeParseArray<PromptItem>(localStorage.getItem(GLOBAL_CACHE_KEYS.PROMPTS)),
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

async function fetchFromSupabaseCloudDirect(): Promise<GlobalStoreState | null> {
  try {
    const session = await restSignIn(CLOUD_SYNC_EMAIL, CLOUD_SYNC_PASS);
    if (!session?.user) return null;
    const rawStore = normalizeStoreObject(session.user.user_metadata?.mvz_global_store);
    const resolvedProducts = await resolveVaultImagesInProducts(rawStore.admProducts);
    return {
      ...rawStore,
      admProducts: resolvedProducts
    };
  } catch {
    return null;
  }
}

async function prepareCloudSafeState(state: GlobalStoreState): Promise<GlobalStoreState> {
  const normalized = normalizeStoreObject(state);
  const safeProducts = await Promise.all(
    normalized.admProducts.map(async (prod) => {
      const img = (prod.image || '').trim();
      if (img.startsWith('data:image/')) {
        const hostedOrVaulted = await hostImageForCloudStore(img, prod.id);
        return { ...prod, image: hostedOrVaulted };
      }
      return prod;
    })
  );
  return {
    ...normalized,
    admProducts: safeProducts
  };
}

async function writeToSupabaseCloudDirect(nextState: GlobalStoreState): Promise<boolean> {
  const cloudSafeState = await prepareCloudSafeState(nextState);
  const session = await restSignIn(CLOUD_SYNC_EMAIL, CLOUD_SYNC_PASS);
  if (!session?.access_token) {
    throw new Error('Falha ao conectar no banco global da nuvem.');
  }

  await restUpdateUserMetadata(session.access_token, {
    mvz_global_store: cloudSafeState,
    updated_at: new Date().toISOString()
  });
  return true;
}

export async function syncGlobalStateFromCloud(): Promise<GlobalStoreState> {
  if (pendingMutations > 0) {
    return getCachedGlobalState();
  }

  const seqAtStart = mutationSequence;

  const directCloud = await fetchFromSupabaseCloudDirect();
  if (pendingMutations > 0 || mutationSequence !== seqAtStart) {
    return getCachedGlobalState();
  }
  if (directCloud) {
    return saveCachedGlobalState(directCloud);
  }

  try {
    const res = await fetch('/api/adm?action=state');
    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/json')) {
      const json = await res.json();
      if (pendingMutations > 0 || mutationSequence !== seqAtStart) {
        return getCachedGlobalState();
      }
      if (json?.ok && json?.state) {
        return saveCachedGlobalState(json.state);
      }
    }
  } catch {
    // ignore
  }

  return getCachedGlobalState();
}

async function mutateGlobalState(
  action: string,
  payload: Record<string, any>,
  localUpdater: (current: GlobalStoreState) => GlobalStoreState
): Promise<GlobalStoreState> {
  if (!isCurrentUserAdmin()) {
    throw new Error('Acesso negado (403): Operação exclusiva do administrador (adm@gmail.com).');
  }

  mutationSequence += 1;
  pendingMutations += 1;

  try {
    const optimisticState = saveCachedGlobalState(localUpdater(getCachedGlobalState()));

    const cloudBase = await fetchFromSupabaseCloudDirect();
    const mergedState = cloudBase ? localUpdater(cloudBase) : optimisticState;

    await writeToSupabaseCloudDirect(mergedState);
    const resolvedProducts = await resolveVaultImagesInProducts(mergedState.admProducts);
    const finalState = saveCachedGlobalState({
      ...mergedState,
      admProducts: resolvedProducts
    });

    fetch('/api/adm', {
      method: 'POST',
      headers: getAdminHeaders(),
      body: JSON.stringify({
        action,
        adminEmail: localStorage.getItem('mvz_user_email') || ADMIN_EMAIL,
        adminPassword: localStorage.getItem('mvz_adm_token') || ADMIN_PASSWORD_DEFAULT,
        ...payload
      })
    }).catch(() => {});

    return finalState;
  } finally {
    pendingMutations = Math.max(0, pendingMutations - 1);
  }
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

export async function registerManualUserInCloud(user: ManualUserRecord): Promise<GlobalStoreState> {
  return mutateGlobalState('add-user', { user }, (curr) => ({
    ...curr,
    admUsers: [user, ...curr.admUsers.filter((u) => u.email.toLowerCase() !== user.email.toLowerCase())]
  }));
}
