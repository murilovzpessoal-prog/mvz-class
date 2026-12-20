import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { createClient } from '@supabase/supabase-js';
import {
  UserPlus,
  Mail,
  Lock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Copy,
  Check,
  ShieldCheck,
  Package,
  BrainCircuit,
  Upload,
  Link2,
  Trash2,
  RotateCcw,
  Search,
  Users,
  Sparkles,
  Film,
  ExternalLink,
  X,
  Plus,
  FolderPlus,
  Image as ImageIcon,
  Video
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { defaultRegisteredEmails } from '../data/defaultUsers';
import { LoopVideo } from '../components/LoopVideo';
import { getCategoryLabel, getPromptPosterUrl } from './BibliotecaPrompts';
import { normalizeExternalLink, resolveVideoUrl } from '../lib/videoResolver';
import {
  ADMIN_EMAIL,
  getCachedGlobalState,
  syncGlobalStateFromCloud,
  publishGlobalProduct,
  deleteGlobalProduct,
  restoreGlobalDefaultProducts,
  publishGlobalPrompt,
  deleteGlobalPrompt,
  restoreGlobalDefaultPrompts,
  createGlobalPromptTopic,
  deleteGlobalPromptTopic,
  createGlobalProductFilter,
  deleteGlobalProductFilter,
  registerManualUserInCloud,
  type GlobalProductItem
} from '../lib/globalStore';
import type { PromptItem } from '../data/prompts';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://juugaynebfxjngbpwfgb.supabase.co';
const SUPABASE_ANON_KEY =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp1dWdheW5lYmZ4am5nYnB3ZmdiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODkzMTg3NTIsImV4cCI6MjEwNDg5NDc1Mn0.RFqQFlDFI1qF-sFCyXUdDvns89aqVbCpvslWfq8v4Dc';

// Cliente isolado sem persistência para não deslogar o ADM ao criar conta de aluno
const tempSupabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
    storageKey: 'mvz_temp_admin_signup'
  }
});

const PROMPT_CATEGORIES = [
  { id: 'animacoes', label: 'Animações' },
  { id: 'pov', label: 'POV' },
  { id: 'mirror-no-face', label: 'Mirror No Face' },
  { id: 'no-face', label: 'No Face' },
  { id: 'one-prompt', label: 'One Prompt' },
  { id: 'cabide', label: 'Cabide' },
  { id: 'boomerang', label: 'Boomerang' },
  { id: 'plus-size', label: 'Plus Size' },
  { id: 'ritmico', label: 'YouTube Create' },
  { id: 'imagens', label: 'Imagens' },
  { id: 'ambientes', label: 'Ambientes' },
  { id: 'trocas', label: 'Trocas' },
  { id: 'influenciadoras', label: 'Influenciadoras' }
];

// Formata valor em R$ XX,XX automaticamente
function formatCurrencyBRL(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  const cents = parseInt(digits, 10);
  const formatted = (cents / 100).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  return `R$ ${formatted}`;
}

// Comprime imagem via canvas (máx. 540px, JPEG 0.74) e tenta hospedar no Imgur automaticamente para deixar o banco na nuvem ultra-leve
function compressProductImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = async () => {
        const canvas = document.createElement('canvas');
        const maxDim = 540;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > maxDim) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          }
        } else if (height > maxDim) {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Falha ao processar imagem no canvas.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.74);

        try {
          const base64Clean = dataUrl.replace(/^data:image\/[a-zA-Z]+;base64,/, '');
          const upRes = await fetch('https://api.imgur.com/3/image', {
            method: 'POST',
            headers: {
              Authorization: 'Client-ID 546c25a59c58ad7',
              'Content-Type': 'application/json',
              Accept: 'application/json'
            },
            body: JSON.stringify({ image: base64Clean, type: 'base64' })
          });
          if (upRes.ok) {
            const upJson = await upRes.json();
            if (upJson?.data?.link) {
              resolve(String(upJson.data.link).replace(/^http:/i, 'https:'));
              return;
            }
          }
        } catch {
          // Usa dataUrl comprimido (~20KB) caso o upload direto não esteja disponível
        }

        resolve(dataUrl);
      };
      img.onerror = () => reject(new Error('Arquivo de imagem inválido.'));
      img.src = e.target?.result as string;
    };
    reader.onerror = () => reject(new Error('Erro ao ler arquivo de imagem.'));
    reader.readAsDataURL(file);
  });
}

export function AdminUsuarios() {
  const navigate = useNavigate();
  const [isAuthorized, setIsAuthorized] = useState<boolean | null>(null);
  const [globalState, setGlobalState] = useState(() => getCachedGlobalState());

  // =========================================================================
  // 1. ESTADO: ADICIONAR PRODUTO (PARA TODOS)
  // =========================================================================
  const [imageTab, setImageTab] = useState<'upload' | 'url'>('upload');
  const [productUploadedImg, setProductUploadedImg] = useState('');
  const [productImageUrl, setProductImageUrl] = useState('');
  const [isDraggingImage, setIsDraggingImage] = useState(false);
  const [productName, setProductName] = useState('');
  const [productPrice, setProductPrice] = useState('');
  const [productCategory, setProductCategory] = useState('Moda Feminina');
  const [productCommission, setProductCommission] = useState('');
  const [productLink, setProductLink] = useState('');
  const [publishingProduct, setPublishingProduct] = useState(false);
  const [productFeedback, setProductFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const [restoringProducts, setRestoringProducts] = useState(false);
  const [showNewProdFilterForm, setShowNewProdFilterForm] = useState(false);
  const [newProdFilterLabel, setNewProdFilterLabel] = useState('');
  const [creatingProdFilter, setCreatingProdFilter] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // =========================================================================
  // 2. ESTADO: ADICIONAR PROMPT EM VÍDEO OU IMAGEM DE REFERÊNCIA (PARA TODOS)
  // =========================================================================
  const [promptMediaType, setPromptMediaType] = useState<'video' | 'image'>('video');
  const [promptRawVideoUrl, setPromptRawVideoUrl] = useState('');
  const [promptResolvedVideoUrl, setPromptResolvedVideoUrl] = useState('');
  const [videoStatus, setVideoStatus] = useState<'idle' | 'converting' | 'ready' | 'error'>('idle');
  const [videoErrorMsg, setVideoErrorMsg] = useState('');
  const [uploadingVideoFile, setUploadingVideoFile] = useState(false);
  const videoFileInputRef = useRef<HTMLInputElement | null>(null);

  const [promptImageTab, setPromptImageTab] = useState<'upload' | 'url'>('upload');
  const [promptUploadedImg, setPromptUploadedImg] = useState('');
  const [promptImageUrl, setPromptImageUrl] = useState('');
  const [isDraggingPromptImage, setIsDraggingPromptImage] = useState(false);
  const promptImgInputRef = useRef<HTMLInputElement | null>(null);
  const [promptTitle, setPromptTitle] = useState('');
  const [promptCategory, setPromptCategory] = useState('animacoes');
  const [promptText, setPromptText] = useState('');
  const [promptDesc, setPromptDesc] = useState('');
  const [publishingPrompt, setPublishingPrompt] = useState(false);
  const [promptFeedback, setPromptFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const [restoringPrompts, setRestoringPrompts] = useState(false);
  const [showNewTopicForm, setShowNewTopicForm] = useState(false);
  const [newTopicLabel, setNewTopicLabel] = useState('');
  const [creatingTopic, setCreatingTopic] = useState(false);

  // =========================================================================
  // 3. ESTADO: CADASTRAR USUÁRIO MANUALMENTE & BUSCA DE USUÁRIOS
  // =========================================================================
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loadingUser, setLoadingUser] = useState(false);
  const [userErrorMsg, setUserErrorMsg] = useState('');
  const [userSuccessData, setUserSuccessData] = useState<{ email: string; password: string; note?: string } | null>(null);
  const [copiedUser, setCopiedUser] = useState(false);
  const [userSearchQuery, setUserSearchQuery] = useState('');

  // Verifica se está logado exclusivamente como adm@gmail.com
  useEffect(() => {
    const checkAdmin = async () => {
      const storedEmail = (localStorage.getItem('mvz_user_email') || '').trim().toLowerCase();
      const { data: { user } } = await supabase.auth.getUser();
      const sessionEmail = (user?.email || '').trim().toLowerCase();

      if (storedEmail === ADMIN_EMAIL) {
        setIsAuthorized(true);
      } else if (!storedEmail && sessionEmail === ADMIN_EMAIL) {
        localStorage.setItem('mvz_user_email', ADMIN_EMAIL);
        setIsAuthorized(true);
      } else {
        setIsAuthorized(false);
        navigate('/', { replace: true });
      }
    };

    checkAdmin();

    syncGlobalStateFromCloud().then((state) => {
      setGlobalState(state);
    });

    const handleUpdate = (e: Event) => {
      const custom = e as CustomEvent;
      if (custom.detail) {
        setGlobalState(custom.detail);
      } else {
        setGlobalState(getCachedGlobalState());
      }
    };

    window.addEventListener('mvz-global-store-updated', handleUpdate);
    return () => window.removeEventListener('mvz-global-store-updated', handleUpdate);
  }, [navigate]);

  // Resolvedor automático ao vivo quando o ADM digita/cola a URL do vídeo do prompt
  useEffect(() => {
    const raw = promptRawVideoUrl.trim();
    if (!raw) {
      setPromptResolvedVideoUrl('');
      setVideoStatus('idle');
      setVideoErrorMsg('');
      return;
    }

    let active = true;
    setVideoStatus('converting');
    setVideoErrorMsg('');

    const timer = setTimeout(async () => {
      const result = await resolveVideoUrl(raw);
      if (!active) return;

      if (result.error || !result.url) {
        setPromptResolvedVideoUrl('');
        setVideoStatus('error');
        setVideoErrorMsg(result.error || 'Link de vídeo inválido.');
      } else {
        setPromptResolvedVideoUrl(result.url);
        // O status final 'ready' será confirmado pelo evento onLoadedData do <LoopVideo>
      }
    }, 350);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [promptRawVideoUrl]);

  // Suporte para colar print (Ctrl+V / Cmd+V) na imagem do produto
  const handleImagePaste = async (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        e.preventDefault();
        const file = items[i].getAsFile();
        if (file) {
          try {
            const compressed = await compressProductImage(file);
            setImageTab('upload');
            setProductUploadedImg(compressed);
            setProductFeedback(null);
          } catch (err: any) {
            setProductFeedback({ type: 'err', msg: err?.message || 'Erro ao colar imagem.' });
          }
        }
        return;
      }
    }
  };

  const handleImageFileSelect = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setProductFeedback({ type: 'err', msg: 'Selecione um arquivo de imagem válido (JPG, PNG, WEBP).' });
      return;
    }
    try {
      const compressed = await compressProductImage(file);
      setProductUploadedImg(compressed);
      setProductFeedback(null);
    } catch (err: any) {
      setProductFeedback({ type: 'err', msg: err?.message || 'Erro ao comprimir imagem.' });
    }
  };

  const allProductCategories = useMemo(() => {
    const defaults = ['Moda Feminina', 'Fitness', 'Plus Size', 'Praia & Verão', 'Acessórios', 'Geral'];
    const customLabels = (globalState.customProductFilters || []).map((f) => f.label);
    return Array.from(new Set([...defaults, ...customLabels]));
  }, [globalState.customProductFilters]);

  const handleCreateProductFilter = async () => {
    const clean = newProdFilterLabel.trim();
    if (!clean) {
      setProductFeedback({ type: 'err', msg: 'Digite o nome do novo filtro de produto.' });
      return;
    }
    setCreatingProdFilter(true);
    setProductFeedback(null);
    try {
      const { state, filter } = await createGlobalProductFilter(clean);
      setGlobalState(state);
      setProductCategory(filter.label);
      setNewProdFilterLabel('');
      setShowNewProdFilterForm(false);
      setProductFeedback({
        type: 'ok',
        msg: `Filtro "${filter.label}" criado para todos os usuários e já selecionado!`
      });
    } catch (err: any) {
      setProductFeedback({ type: 'err', msg: err?.message || 'Erro ao criar filtro de produto.' });
    } finally {
      setCreatingProdFilter(false);
    }
  };

  const handleDeleteProductFilter = async (filterId: string, filterLabel: string) => {
    try {
      const next = await deleteGlobalProductFilter(filterId);
      setGlobalState(next);
      if (productCategory === filterLabel) {
        setProductCategory('Moda Feminina');
      }
    } catch (err: any) {
      alert(err?.message || 'Erro ao remover filtro.');
    }
  };

  // Publicar Produto Global
  const handlePublishProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setProductFeedback(null);

    const activeImage = imageTab === 'upload' ? productUploadedImg : productImageUrl.trim();
    if (!activeImage) {
      setProductFeedback({ type: 'err', msg: 'Adicione uma foto do produto (subindo imagem ou colando URL).' });
      return;
    }
    if (!productName.trim()) {
      setProductFeedback({ type: 'err', msg: 'Informe o nome do produto.' });
      return;
    }
    if (!productLink.trim()) {
      setProductFeedback({ type: 'err', msg: 'Informe o link de redirecionamento do produto.' });
      return;
    }

    let chosenCategory = productCategory.trim();
    if (showNewProdFilterForm && newProdFilterLabel.trim()) {
      try {
        const { state, filter } = await createGlobalProductFilter(newProdFilterLabel.trim());
        setGlobalState(state);
        chosenCategory = filter.label;
        setNewProdFilterLabel('');
        setShowNewProdFilterForm(false);
      } catch {
        // usa categoria digitada
      }
    }

    const normalizedLink = normalizeExternalLink(productLink);
    const isPlus = chosenCategory.toLowerCase().includes('plus');

    const newProduct: GlobalProductItem = {
      id: `adm-prod-${Date.now()}`,
      name: productName.trim().toUpperCase(),
      price: productPrice.trim(),
      category: chosenCategory,
      commission: productCommission.trim(),
      link: normalizedLink,
      image: activeImage,
      isPlusSize: isPlus,
      isNew: true,
      isCustom: true,
      createdAt: new Date().toLocaleString('pt-BR')
    };

    setPublishingProduct(true);
    try {
      const next = await publishGlobalProduct(newProduct);
      setGlobalState(next);
      setProductName('');
      setProductPrice('');
      setProductCommission('');
      setProductLink('');
      setProductUploadedImg('');
      setProductImageUrl('');
      setProductFeedback({
        type: 'ok',
        msg: 'Produto publicado na nuvem com sucesso! Já está visível para todos os usuários.'
      });
    } catch (err: any) {
      setProductFeedback({ type: 'err', msg: err?.message || 'Erro ao publicar produto.' });
    } finally {
      setPublishingProduct(false);
    }
  };

  const handleRemoveAdmProduct = async (id: string | number) => {
    try {
      const next = await deleteGlobalProduct(id);
      setGlobalState(next);
    } catch (err: any) {
      alert(err?.message || 'Erro ao remover produto.');
    }
  };

  const handleRestoreDefaultProducts = async () => {
    setRestoringProducts(true);
    try {
      const next = await restoreGlobalDefaultProducts();
      setGlobalState(next);
    } catch (err: any) {
      alert(err?.message || 'Erro ao restaurar produtos.');
    } finally {
      setRestoringProducts(false);
    }
  };

  const handlePromptImagePaste = async (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        e.preventDefault();
        const file = items[i].getAsFile();
        if (file) {
          try {
            const compressed = await compressProductImage(file);
            setPromptImageTab('upload');
            setPromptUploadedImg(compressed);
            setPromptFeedback(null);
          } catch (err: any) {
            setPromptFeedback({ type: 'err', msg: err?.message || 'Erro ao colar imagem.' });
          }
        }
        return;
      }
    }
  };

  const handlePromptImageFileSelect = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setPromptFeedback({ type: 'err', msg: 'Selecione um arquivo de imagem válido (JPG, PNG, WEBP).' });
      return;
    }
    try {
      const compressed = await compressProductImage(file);
      setPromptUploadedImg(compressed);
      setPromptFeedback(null);
    } catch (err: any) {
      setPromptFeedback({ type: 'err', msg: err?.message || 'Erro ao comprimir imagem.' });
    }
  };

  const handleVideoFileUpload = async (file: File) => {
    if (!file.type.startsWith('video/')) {
      setPromptFeedback({ type: 'err', msg: 'Selecione um arquivo de vídeo (.mp4, .mov ou .webm).' });
      return;
    }
    setUploadingVideoFile(true);
    setVideoStatus('converting');
    setVideoErrorMsg('');
    setPromptFeedback(null);
    try {
      const formData = new FormData();
      formData.append('video', file);
      const res = await fetch('https://api.imgur.com/3/upload', {
        method: 'POST',
        headers: {
          Authorization: 'Client-ID 546c25a59c58ad7'
        },
        body: formData
      });
      if (!res.ok) {
        throw new Error('O servidor de vídeo recusou ou o arquivo é grande demais. Cole o link direto do Imgur/Dropbox.');
      }
      const json = await res.json();
      const uploadedUrl = (json?.data?.mp4 || json?.data?.link || '').replace(/^http:/i, 'https:');
      if (!uploadedUrl) {
        throw new Error('Não foi possível obter o link .mp4 após o envio. Cole a URL do vídeo.');
      }
      setPromptRawVideoUrl(uploadedUrl);
      setPromptResolvedVideoUrl(uploadedUrl);
      setVideoStatus('ready');
    } catch (err: any) {
      setVideoStatus('error');
      setVideoErrorMsg(err?.message || 'Falha ao subir vídeo.');
    } finally {
      setUploadingVideoFile(false);
    }
  };

  // Publicar Prompt Global (Vídeo em Loop ou Imagem de Referência)
  const handlePublishPrompt = async (e: React.FormEvent) => {
    e.preventDefault();
    setPromptFeedback(null);

    if (!promptTitle.trim()) {
      setPromptFeedback({ type: 'err', msg: 'Informe o nome do prompt ou referência.' });
      return;
    }

    let targetCategory = promptCategory;
    if (showNewTopicForm && newTopicLabel.trim()) {
      try {
        const { state, topic } = await createGlobalPromptTopic(newTopicLabel.trim());
        setGlobalState(state);
        targetCategory = topic.id;
        setNewTopicLabel('');
        setShowNewTopicForm(false);
      } catch (err: any) {
        setPromptFeedback({ type: 'err', msg: err?.message || 'Erro ao criar novo filtro.' });
        return;
      }
    }

    let newPrompt: PromptItem;

    if (promptMediaType === 'image') {
      const activeImg = promptImageTab === 'upload' ? promptUploadedImg : promptImageUrl.trim();
      if (!activeImg) {
        setPromptFeedback({ type: 'err', msg: 'Adicione uma imagem de referência (subindo foto ou colando URL).' });
        return;
      }
      const hasPromptText = Boolean(promptText.trim());
      const cleanDesc = promptDesc.trim()
        ? promptDesc.trim()
        : hasPromptText
        ? promptText.trim().slice(0, 140) + (promptText.trim().length > 140 ? '...' : '')
        : 'Imagem de referência. Clique para baixar.';

      newPrompt = {
        id: `adm-prompt-${Date.now()}`,
        title: promptTitle.trim().toUpperCase(),
        category: targetCategory,
        desc: cleanDesc,
        promptText: promptText.trim(),
        thumbnailUrl: activeImg,
        videoUrl: activeImg,
        isDownloadOnly: !hasPromptText,
        isNew: true,
        isCustom: true,
        createdAt: new Date().toLocaleString('pt-BR')
      };
    } else {
      if (!promptRawVideoUrl.trim()) {
        setPromptFeedback({ type: 'err', msg: 'Cole a URL do vídeo hospedado ou suba um arquivo .mp4.' });
        return;
      }

      const resolved = await resolveVideoUrl(promptRawVideoUrl);
      if (resolved.error || !resolved.url) {
        setVideoStatus('error');
        setVideoErrorMsg(resolved.error || 'Link de vídeo inválido.');
        setPromptFeedback({
          type: 'err',
          msg: resolved.error || 'Não foi possível validar o vídeo .mp4. Verifique o link para não criar card preto.'
        });
        return;
      }

      if (!promptText.trim()) {
        setPromptFeedback({ type: 'err', msg: 'Informe o texto do prompt para o usuário copiar.' });
        return;
      }

      const cleanDesc = promptDesc.trim()
        ? promptDesc.trim()
        : promptText.trim().slice(0, 140) + (promptText.trim().length > 140 ? '...' : '');

      newPrompt = {
        id: `adm-prompt-${Date.now()}`,
        title: promptTitle.trim().toUpperCase(),
        category: targetCategory,
        desc: cleanDesc,
        promptText: promptText.trim(),
        videoUrl: resolved.url,
        isNew: true,
        isCustom: true,
        createdAt: new Date().toLocaleString('pt-BR')
      };
    }

    setPublishingPrompt(true);
    try {
      const next = await publishGlobalPrompt(newPrompt);
      setGlobalState(next);
      setPromptRawVideoUrl('');
      setPromptResolvedVideoUrl('');
      setVideoStatus('idle');
      setVideoErrorMsg('');
      setPromptUploadedImg('');
      setPromptImageUrl('');
      setPromptTitle('');
      setPromptText('');
      setPromptDesc('');
      setPromptFeedback({
        type: 'ok',
        msg:
          promptMediaType === 'image'
            ? 'Imagem de referência publicada com sucesso! Já está visível na Biblioteca de Prompts de todos os alunos.'
            : 'Prompt em vídeo publicado com sucesso! Já está rodando em loop na Biblioteca de Prompts de todos os alunos.'
      });
    } catch (err: any) {
      setPromptFeedback({ type: 'err', msg: err?.message || 'Erro ao publicar.' });
    } finally {
      setPublishingPrompt(false);
    }
  };

  const handleRemoveAdmPrompt = async (id: string) => {
    try {
      const next = await deleteGlobalPrompt(id);
      setGlobalState(next);
    } catch (err: any) {
      alert(err?.message || 'Erro ao remover prompt.');
    }
  };

  const handleRestoreDefaultPrompts = async () => {
    setRestoringPrompts(true);
    try {
      const next = await restoreGlobalDefaultPrompts();
      setGlobalState(next);
    } catch (err: any) {
      alert(err?.message || 'Erro ao restaurar prompts.');
    } finally {
      setRestoringPrompts(false);
    }
  };

  const allPromptCategories = useMemo(() => {
    const customList = (globalState.customPromptTopics || []).map((t) => ({
      id: t.id,
      label: t.label
    }));
    return [...PROMPT_CATEGORIES, ...customList];
  }, [globalState.customPromptTopics]);

  const handleCreatePromptTopic = async () => {
    const clean = newTopicLabel.trim();
    if (!clean) {
      setPromptFeedback({ type: 'err', msg: 'Digite o nome do novo tópico de prompt.' });
      return;
    }
    setCreatingTopic(true);
    setPromptFeedback(null);
    try {
      const { state, topic } = await createGlobalPromptTopic(clean);
      setGlobalState(state);
      setPromptCategory(topic.id);
      setNewTopicLabel('');
      setShowNewTopicForm(false);
      setPromptFeedback({
        type: 'ok',
        msg: `Tópico "${topic.label}" criado para todos os usuários e já selecionado!`
      });
    } catch (err: any) {
      setPromptFeedback({ type: 'err', msg: err?.message || 'Erro ao criar tópico.' });
    } finally {
      setCreatingTopic(false);
    }
  };

  const handleDeletePromptTopic = async (topicId: string) => {
    try {
      const next = await deleteGlobalPromptTopic(topicId);
      setGlobalState(next);
      if (promptCategory === topicId) {
        setPromptCategory('animacoes');
      }
    } catch (err: any) {
      alert(err?.message || 'Erro ao remover tópico.');
    }
  };

  // Cadastro Manual de Usuário (Mantido 100% funcional + sincronizado)
  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserErrorMsg('');
    setUserSuccessData(null);

    const cleanEmail = email.trim().toLowerCase();
    const cleanPassword = password.trim();

    if (!cleanEmail || !cleanEmail.includes('@')) {
      setUserErrorMsg('Digite um e-mail válido.');
      return;
    }

    if (!cleanPassword || cleanPassword.length < 6) {
      setUserErrorMsg('A senha precisa ter pelo menos 6 caracteres.');
      return;
    }

    setLoadingUser(true);

    try {
      const webhookPayload = JSON.stringify({
        event_type: 'paid',
        action: 'set_password',
        email: cleanEmail,
        password: cleanPassword,
        customer: { email: cleanEmail }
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

      let signUpError: any = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        if (attempt > 0) {
          await new Promise((r) => setTimeout(r, 700));
        }
        const { error } = await tempSupabase.auth.signUp({
          email: cleanEmail,
          password: cleanPassword
        });

        if (!error) {
          signUpError = null;
          break;
        }

        const msg = (error.message || '').toLowerCase();
        if (msg.includes('already registered') || msg.includes('already exists') || msg.includes('user already')) {
          signUpError = 'ALREADY_EXISTS';
          break;
        }
        signUpError = error;
      }

      if (signUpError && signUpError !== 'ALREADY_EXISTS') {
        setUserErrorMsg(
          `Não foi possível concluir o cadastro automático (${signUpError.message || 'Erro no banco'}). Tente novamente em alguns segundos.`
        );
        setLoadingUser(false);
        return;
      }

      const note =
        signUpError === 'ALREADY_EXISTS'
          ? 'Este e-mail já possuía conta criada e sua compra foi reativada. Ele pode entrar com a senha anterior ou com a senha mestra (mvz2026k).'
          : undefined;

      setUserSuccessData({ email: cleanEmail, password: cleanPassword, note });

      const nextState = await registerManualUserInCloud({
        email: cleanEmail,
        password: cleanPassword,
        createdAt: new Date().toLocaleString('pt-BR')
      });
      setGlobalState(nextState);

      setEmail('');
      setPassword('');
    } catch (err: any) {
      setUserErrorMsg(err.message || 'Erro ao cadastrar usuário.');
    } finally {
      setLoadingUser(false);
    }
  };

  const handleCopyCredentials = () => {
    if (!userSuccessData) return;
    const text = `✅ Seu acesso à Área de Membros MVZ Class foi liberado!\n\n🔗 Link: https://mvzclass.com.br/login\n📧 E-mail: ${userSuccessData.email}\n🔑 Senha: ${userSuccessData.password}`;
    navigator.clipboard.writeText(text);
    setCopiedUser(true);
    setTimeout(() => setCopiedUser(false), 2000);
  };

  // Lista combinada e buscável de todos os usuários cadastrados
  const allUsersList = useMemo(() => {
    const manualEmails = new Set((globalState.admUsers || []).map((u) => u.email.toLowerCase()));
    const manualEntries = (globalState.admUsers || []).map((u) => ({
      email: u.email.toLowerCase(),
      password: u.password,
      createdAt: u.createdAt,
      isManual: true
    }));

    const baseEntries = defaultRegisteredEmails
      .filter((em) => !manualEmails.has(em.toLowerCase()))
      .map((em) => ({
        email: em.toLowerCase(),
        password: '',
        createdAt: 'Ativo na Base',
        isManual: false
      }));

    return [...manualEntries, ...baseEntries];
  }, [globalState.admUsers]);

  const filteredUsersList = useMemo(() => {
    const q = userSearchQuery.trim().toLowerCase();
    if (!q) return allUsersList;
    return allUsersList.filter((u) => u.email.includes(q));
  }, [allUsersList, userSearchQuery]);

  if (isAuthorized === null || isAuthorized === false) {
    return null;
  }

  const previewProductImage = imageTab === 'upload' ? productUploadedImg : productImageUrl.trim();

  return (
    <div className="w-full max-w-7xl mx-auto pb-20 animate-in fade-in duration-300 space-y-8">
      {/* =====================================================================
          TOPO (HEADER): CONTADORES RÁPIDOS & ATALHOS
      ===================================================================== */}
      <div className="bg-[#08080e] border border-white/10 rounded-3xl p-6 md:p-8 shadow-2xl relative overflow-hidden">
        <div className="absolute -top-24 -right-24 w-72 h-72 bg-[#00e5ff]/10 rounded-full blur-[100px] pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#00e5ff]/10 border border-[#00e5ff]/30 text-[#00e5ff] text-[10px] font-black uppercase tracking-widest mb-3">
              <ShieldCheck className="w-3.5 h-3.5" />
              Central de Comando ADM • {ADMIN_EMAIL}
            </div>
            <h1 className="text-2xl md:text-4xl font-black text-white tracking-tight">
              Gerenciamento Global da Plataforma
            </h1>
            <p className="text-xs md:text-sm text-white/50 mt-1">
              Publique ou remova produtos, prompts em vídeo e cadastre usuários manualmente com sincronização instantânea para todos os alunos.
            </p>
          </div>

          {/* Botões de Atalho Rápido */}
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/produtos')}
              className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white text-xs font-bold flex items-center gap-2 transition-all cursor-pointer"
            >
              <Package className="w-4 h-4 text-[#00e5ff]" />
              Ir para Produtos
              <ExternalLink className="w-3.5 h-3.5 text-white/40" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/prompts')}
              className="px-4 py-2.5 rounded-xl bg-[#00e5ff]/15 hover:bg-[#00e5ff]/25 border border-[#00e5ff]/30 text-[#00e5ff] text-xs font-bold flex items-center gap-2 transition-all cursor-pointer"
            >
              <BrainCircuit className="w-4 h-4" />
              Ir para Biblioteca de Prompts
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Contadores Rápidos */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-6 pt-6 border-t border-white/10">
          <div className="bg-[#040407] border border-white/5 rounded-2xl p-4 flex items-center gap-4">
            <div className="w-11 h-11 rounded-xl bg-[#00e5ff]/10 border border-[#00e5ff]/25 flex items-center justify-center text-[#00e5ff]">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-widest text-white/40 block">
                Total de Usuários
              </span>
              <span className="text-2xl font-black text-white">{allUsersList.length}</span>
            </div>
          </div>

          <div className="bg-[#040407] border border-white/5 rounded-2xl p-4 flex items-center gap-4">
            <div className="w-11 h-11 rounded-xl bg-[#ff007f]/10 border border-[#ff007f]/25 flex items-center justify-center text-[#ff007f]">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-widest text-white/40 block">
                Produtos ADM Publicados
              </span>
              <span className="text-2xl font-black text-white">{globalState.admProducts.length}</span>
            </div>
          </div>

          <div className="bg-[#040407] border border-white/5 rounded-2xl p-4 flex items-center gap-4">
            <div className="w-11 h-11 rounded-xl bg-[#00ff66]/10 border border-[#00ff66]/25 flex items-center justify-center text-[#00ff66]">
              <Film className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-widest text-white/40 block">
                Prompts ADM em Vídeo
              </span>
              <span className="text-2xl font-black text-white">{globalState.admPrompts.length}</span>
            </div>
          </div>
        </div>
      </div>

      {/* =====================================================================
          LINHA 1: GRID 2 COLUNAS (ADICIONAR PRODUTO | ADICIONAR PROMPT)
      ===================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* -----------------------------------------------------------------
            COLUNA ESQUERDA: ADICIONAR PRODUTO (PARA TODOS)
        ----------------------------------------------------------------- */}
        <div
          onPaste={handleImagePaste}
          className="bg-[#08080e] border border-white/10 rounded-3xl p-6 md:p-7 shadow-2xl space-y-6"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#ff007f]/15 border border-[#ff007f]/30 flex items-center justify-center text-[#ff007f]">
                <Package className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-black text-white">Adicionar Produto (Para Todos)</h2>
                <p className="text-xs text-white/45">Publica imediatamente na aba Produtos de todos os alunos</p>
              </div>
            </div>

            {globalState.hiddenProductIds.length > 0 && (
              <button
                type="button"
                onClick={handleRestoreDefaultProducts}
                disabled={restoringProducts}
                className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <RotateCcw className={`w-3.5 h-3.5 ${restoringProducts ? 'animate-spin' : ''}`} />
                Restaurar padrão excluído(s) ({globalState.hiddenProductIds.length})
              </button>
            )}
          </div>

          <form onSubmit={handlePublishProduct} className="space-y-4">
            {/* Abas de Imagem: Subir Imagem vs Colar Link URL */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-bold text-white/70 uppercase tracking-wider">
                  Imagem do Produto *
                </label>
                <div className="inline-flex rounded-xl bg-[#030306] p-1 border border-white/10">
                  <button
                    type="button"
                    onClick={() => setImageTab('upload')}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                      imageTab === 'upload'
                        ? 'bg-[#00e5ff] text-black'
                        : 'text-white/60 hover:text-white'
                    }`}
                  >
                    <Upload className="w-3 h-3" />
                    Subir Imagem
                  </button>
                  <button
                    type="button"
                    onClick={() => setImageTab('url')}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                      imageTab === 'url'
                        ? 'bg-[#00e5ff] text-black'
                        : 'text-white/60 hover:text-white'
                    }`}
                  >
                    <Link2 className="w-3 h-3" />
                    Colar Link URL
                  </button>
                </div>
              </div>

              {imageTab === 'upload' ? (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingImage(true);
                  }}
                  onDragLeave={() => setIsDraggingImage(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDraggingImage(false);
                    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
                      handleImageFileSelect(e.dataTransfer.files[0]);
                    }
                  }}
                  className={`relative border-2 border-dashed rounded-2xl p-4 text-center cursor-pointer transition-all ${
                    isDraggingImage
                      ? 'border-[#00e5ff] bg-[#00e5ff]/10'
                      : 'border-white/15 hover:border-[#00e5ff]/50 bg-[#030306]'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files && e.target.files[0]) {
                        handleImageFileSelect(e.target.files[0]);
                      }
                    }}
                  />
                  {productUploadedImg ? (
                    <div className="flex items-center gap-4">
                      <img
                        src={productUploadedImg}
                        alt="Preview"
                        referrerPolicy="no-referrer"
                        className="w-16 h-20 object-cover rounded-xl border border-white/15 shrink-0"
                      />
                      <div className="text-left flex-1">
                        <p className="text-xs font-bold text-[#00ff66] mb-1">
                          Imagem comprimida e pronta!
                        </p>
                        <p className="text-[11px] text-white/45">
                          Clique para trocar ou cole outro print (Ctrl+V / Cmd+V)
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setProductUploadedImg('');
                        }}
                        className="p-2 rounded-lg bg-red-500/15 text-red-400 hover:bg-red-500/25"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="py-3">
                      <Upload className="w-6 h-6 text-[#00e5ff] mx-auto mb-2" />
                      <p className="text-xs font-bold text-white">
                        Clique para escolher, arraste a foto ou cole um print (Ctrl+V / Cmd+V)
                      </p>
                      <p className="text-[11px] text-white/40 mt-1">
                        Compressão inteligente automática (máx. 820px • JPEG leve)
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-3">
                  <input
                    type="text"
                    value={productImageUrl}
                    onChange={(e) => setProductImageUrl(e.target.value)}
                    placeholder="https://i.imgur.com/exemplo.jpeg"
                    className="flex-1 bg-[#030306] border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/25 focus:outline-none focus:border-[#00e5ff]"
                  />
                  {previewProductImage && (
                    <div className="w-12 h-12 rounded-xl overflow-hidden border border-white/15 bg-black shrink-0">
                      <img
                        src={previewProductImage}
                        alt="Miniatura"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Nome do Produto */}
            <div>
              <label className="text-xs font-bold text-white/70 uppercase tracking-wider block mb-1.5">
                Nome do Produto *
              </label>
              <input
                type="text"
                required
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder="Ex: CONJUNTO FITNESS SUPLEX PREMIUM"
                className="w-full bg-[#030306] border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/25 focus:outline-none focus:border-[#00e5ff]"
              />
            </div>

            {/* Valor, Categoria e Comissão */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-bold text-white/70 uppercase tracking-wider block mb-1.5">
                  Valor (Opcional)
                </label>
                <input
                  type="text"
                  value={productPrice}
                  onChange={(e) => setProductPrice(formatCurrencyBRL(e.target.value))}
                  placeholder="R$ 49,90"
                  className="w-full bg-[#030306] border border-white/10 rounded-xl px-3.5 py-3 text-sm text-white placeholder:text-white/25 focus:outline-none focus:border-[#00e5ff]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="text-xs font-bold text-white/70 uppercase tracking-wider">
                    Filtro / Categoria
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowNewProdFilterForm((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#ff007f] hover:text-white transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {showNewProdFilterForm ? 'Fechar' : 'Novo Filtro'}
                  </button>
                </div>
                <select
                  value={productCategory}
                  onChange={(e) => setProductCategory(e.target.value)}
                  className="w-full bg-[#030306] border border-white/10 rounded-xl px-3.5 py-3 text-sm text-white focus:outline-none focus:border-[#00e5ff]"
                >
                  {allProductCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-white/70 uppercase tracking-wider block mb-1.5">
                  Comissão (%)
                </label>
                <input
                  type="text"
                  value={productCommission}
                  onChange={(e) => setProductCommission(e.target.value.replace(/[^\d.,%]/g, ''))}
                  placeholder="Ex: 15%"
                  className="w-full bg-[#030306] border border-white/10 rounded-xl px-3.5 py-3 text-sm text-white placeholder:text-white/25 focus:outline-none focus:border-[#00e5ff]"
                />
              </div>
            </div>

            {/* Criar Novo Filtro de Produto (Global para Todos) */}
            {showNewProdFilterForm && (
              <div className="bg-[#030306] border border-[#ff007f]/30 rounded-2xl p-3.5 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-[#ff007f]">
                  <FolderPlus className="w-4 h-4" />
                  <span>Criar Novo Filtro na Aba Produtos</span>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={newProdFilterLabel}
                    onChange={(e) => setNewProdFilterLabel(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleCreateProductFilter();
                      }
                    }}
                    placeholder="Ex: Achadinhos Virais, Eletrônicos, Casa..."
                    className="flex-1 bg-[#08080e] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-white/25 focus:outline-none focus:border-[#ff007f]"
                  />
                  <button
                    type="button"
                    onClick={handleCreateProductFilter}
                    disabled={creatingProdFilter}
                    className="px-4 py-2.5 rounded-xl bg-[#ff007f] hover:bg-[#e00070] text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    {creatingProdFilter ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                    Criar Filtro
                  </button>
                </div>
              </div>
            )}

            {(globalState.customProductFilters || []).length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-white/40 mr-1">
                  Filtros de produtos:
                </span>
                {globalState.customProductFilters.map((flt) => (
                  <span
                    key={flt.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#ff007f]/10 border border-[#ff007f]/30 text-[#ff007f] text-[11px] font-bold"
                  >
                    {flt.label}
                    <button
                      type="button"
                      onClick={() => handleDeleteProductFilter(flt.id, flt.label)}
                      title="Remover filtro"
                      className="text-white/50 hover:text-red-400 transition-colors cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {/* Link de Redirecionamento */}
            <div>
              <label className="text-xs font-bold text-white/70 uppercase tracking-wider block mb-1.5">
                Link de Redirecionamento *
              </label>
              <input
                type="text"
                required
                value={productLink}
                onChange={(e) => setProductLink(e.target.value)}
                placeholder="https://vt.tiktok.com/..."
                className="w-full bg-[#030306] border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/25 focus:outline-none focus:border-[#00e5ff]"
              />
            </div>

            {productFeedback && (
              <div
                className={`rounded-xl p-3.5 text-xs font-medium flex items-center gap-2.5 border ${
                  productFeedback.type === 'ok'
                    ? 'bg-[#00ff66]/10 border-[#00ff66]/30 text-[#00ff66]'
                    : 'bg-red-500/10 border-red-500/30 text-red-400'
                }`}
              >
                {productFeedback.type === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{productFeedback.msg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={publishingProduct}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-[#ff007f] to-[#ff4d88] hover:opacity-95 text-white font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 shadow-[0_0_25px_rgba(255,0,127,0.3)] transition-all cursor-pointer disabled:opacity-50"
            >
              {publishingProduct ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Publicando Produto...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Publicar Produto para Todos
                </>
              )}
            </button>
          </form>

          {/* Lista de Produtos Publicados pelo ADM */}
          <div className="pt-4 border-t border-white/10">
            <h3 className="text-xs font-black uppercase tracking-widest text-white/45 mb-3">
              Produtos Publicados pelo ADM ({globalState.admProducts.length})
            </h3>
            {globalState.admProducts.length === 0 ? (
              <p className="text-xs text-white/35 bg-[#030306] border border-white/5 rounded-xl p-4 text-center">
                Nenhum produto extra publicado ainda. Os produtos adicionados aparecerão aqui e no topo da aba Produtos.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                {globalState.admProducts.map((prod) => (
                  <div
                    key={prod.id}
                    className="flex items-center justify-between gap-3 bg-[#030306] border border-white/10 rounded-xl p-2.5"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={prod.image}
                        alt={prod.name}
                        referrerPolicy="no-referrer"
                        className="w-11 h-11 rounded-lg object-cover border border-white/10 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">{prod.name}</p>
                        <p className="text-[11px] text-white/45">
                          {prod.price || 'Sem valor'} {prod.category ? `• ${prod.category}` : ''}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveAdmProduct(prod.id)}
                      className="px-2.5 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-400 text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remover
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* -----------------------------------------------------------------
            COLUNA DIREITA: ADICIONAR PROMPT EM VÍDEO (PARA TODOS)
        ----------------------------------------------------------------- */}
        <div className="bg-[#08080e] border border-white/10 rounded-3xl p-6 md:p-7 shadow-2xl space-y-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#00e5ff]/15 border border-[#00e5ff]/30 flex items-center justify-center text-[#00e5ff]">
                <BrainCircuit className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-black text-white">Adicionar Prompt ou Imagem (Para Todos)</h2>
                <p className="text-xs text-white/45">Publique vídeos em loop, imagens de referência e novos filtros</p>
              </div>
            </div>

            {globalState.hiddenPromptIds.length > 0 && (
              <button
                type="button"
                onClick={handleRestoreDefaultPrompts}
                disabled={restoringPrompts}
                className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <RotateCcw className={`w-3.5 h-3.5 ${restoringPrompts ? 'animate-spin' : ''}`} />
                Restaurar padrão excluído(s) ({globalState.hiddenPromptIds.length})
              </button>
            )}
          </div>

          <form onSubmit={handlePublishPrompt} onPaste={promptMediaType === 'image' ? handlePromptImagePaste : undefined} className="space-y-4">
            {/* Seletor de Tipo: Vídeo em Loop ou Imagem de Referência */}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setPromptMediaType('video');
                  setPromptFeedback(null);
                }}
                className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 border transition-all cursor-pointer ${
                  promptMediaType === 'video'
                    ? 'bg-[#00e5ff]/15 border-[#00e5ff]/50 text-[#00e5ff]'
                    : 'bg-white/5 border-white/10 text-white/60 hover:text-white'
                }`}
              >
                <Video className="w-4 h-4" />
                Vídeo em Loop (.mp4)
              </button>
              <button
                type="button"
                onClick={() => {
                  setPromptMediaType('image');
                  setPromptFeedback(null);
                }}
                className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 border transition-all cursor-pointer ${
                  promptMediaType === 'image'
                    ? 'bg-[#00e5ff]/15 border-[#00e5ff]/50 text-[#00e5ff]'
                    : 'bg-white/5 border-white/10 text-white/60 hover:text-white'
                }`}
              >
                <ImageIcon className="w-4 h-4" />
                Imagem de Referência
              </button>
            </div>

            {promptMediaType === 'video' ? (
              /* URL do Vídeo Hospedado ou Upload MP4 + Prévia Ao Vivo em Loop */
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="text-xs font-bold text-white/70 uppercase tracking-wider">
                    Vídeo (.mp4 ou Link Hospedado) *
                  </label>
                  <button
                    type="button"
                    onClick={() => videoFileInputRef.current?.click()}
                    disabled={uploadingVideoFile}
                    className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#00e5ff] hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {uploadingVideoFile ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Enviando vídeo...
                      </>
                    ) : (
                      <>
                        <Upload className="w-3.5 h-3.5" />
                        Subir arquivo .mp4
                      </>
                    )}
                  </button>
                  <input
                    ref={videoFileInputRef}
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleVideoFileUpload(f);
                    }}
                  />
                </div>
                <input
                  type="text"
                  value={promptRawVideoUrl}
                  onChange={(e) => setPromptRawVideoUrl(e.target.value)}
                  placeholder="Ex: https://imgur.com/a/ID ou https://i.imgur.com/ID.mp4"
                  className="w-full bg-[#030306] border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/25 focus:outline-none focus:border-[#00e5ff]"
                />

                {/* Status da Conversão + Player Preview em Loop */}
                {promptRawVideoUrl.trim() !== '' && (
                  <div className="mt-3 bg-[#030306] border border-white/10 rounded-2xl p-3.5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      {videoStatus === 'converting' && (
                        <span className="text-xs font-bold text-[#00e5ff] flex items-center gap-2">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          Convertendo link...
                        </span>
                      )}
                      {videoStatus === 'ready' && (
                        <span className="text-xs font-bold text-[#00ff66] flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4" />
                          Vídeo carregado e rodando em loop!
                        </span>
                      )}
                      {videoStatus === 'error' && (
                        <span className="text-xs font-bold text-red-400 flex items-center gap-2">
                          <AlertCircle className="w-4 h-4 shrink-0" />
                          {videoErrorMsg || 'Erro ao carregar o vídeo.'}
                        </span>
                      )}
                    </div>

                    {promptResolvedVideoUrl && videoStatus !== 'error' && (
                      <div className="flex items-center gap-4">
                        <div className="w-24 aspect-[9/14] rounded-xl overflow-hidden bg-black border border-white/15 shrink-0">
                          <LoopVideo
                            src={promptResolvedVideoUrl}
                            className="w-full h-full"
                            onStatusChange={(st, _url, errMsg) => {
                              if (st === 'ready') {
                                setVideoStatus('ready');
                                setVideoErrorMsg('');
                              } else if (st === 'error') {
                                setVideoStatus('error');
                                setVideoErrorMsg(errMsg || 'Falha ao reproduzir o arquivo .mp4.');
                              }
                            }}
                          />
                        </div>
                        <div className="min-w-0 flex-1 text-xs space-y-1">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-white/40 block">
                            Link Direto .MP4 Resolvido:
                          </span>
                          <p className="font-mono text-[11px] text-[#00e5ff] truncate">
                            {promptResolvedVideoUrl}
                          </p>
                          <p className="text-[11px] text-white/45">
                            Prévia ao vivo confirmada para evitar card com tela preta.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              /* Imagem de Referência (Upload/Arraste/Ctrl+V ou Link URL) */
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-white/70 uppercase tracking-wider">
                    Imagem de Referência *
                  </label>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPromptImageTab('upload')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                        promptImageTab === 'upload'
                          ? 'bg-[#00e5ff] text-black'
                          : 'bg-white/5 text-white/60 hover:text-white'
                      }`}
                    >
                      Subir Foto / Print
                    </button>
                    <button
                      type="button"
                      onClick={() => setPromptImageTab('url')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                        promptImageTab === 'url'
                          ? 'bg-[#00e5ff] text-black'
                          : 'bg-white/5 text-white/60 hover:text-white'
                      }`}
                    >
                      Colar Link URL
                    </button>
                  </div>
                </div>

                {promptImageTab === 'upload' ? (
                  <div
                    onClick={() => promptImgInputRef.current?.click()}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDraggingPromptImage(true);
                    }}
                    onDragLeave={() => setIsDraggingPromptImage(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDraggingPromptImage(false);
                      const file = e.dataTransfer.files?.[0];
                      if (file) handlePromptImageFileSelect(file);
                    }}
                    className={`border-2 border-dashed rounded-2xl p-4 text-center cursor-pointer transition-all ${
                      isDraggingPromptImage
                        ? 'border-[#00e5ff] bg-[#00e5ff]/10'
                        : 'border-white/15 bg-[#030306] hover:border-white/30'
                    }`}
                  >
                    <input
                      ref={promptImgInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handlePromptImageFileSelect(file);
                      }}
                    />
                    {promptUploadedImg ? (
                      <div className="flex items-center gap-4 text-left">
                        <img
                          src={promptUploadedImg}
                          alt="Prévia referência"
                          referrerPolicy="no-referrer"
                          className="w-16 h-22 rounded-xl object-cover border border-white/15 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-[#00ff66] mb-1">
                            Imagem de referência carregada!
                          </p>
                          <p className="text-[11px] text-white/45">
                            Clique para trocar ou cole outro print (Ctrl+V).
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPromptUploadedImg('');
                          }}
                          className="p-1.5 rounded-lg bg-white/5 hover:bg-red-500/20 text-white/50 hover:text-red-400"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <div className="py-2">
                        <Upload className="w-6 h-6 text-[#00e5ff] mx-auto mb-2" />
                        <p className="text-xs font-bold text-white/80">
                          Clique para escolher, arraste a imagem ou cole print (Ctrl+V / Cmd+V)
                        </p>
                        <p className="text-[11px] text-white/40 mt-1">
                          Ideal para Ambientes, Influenciadoras, Trocas e Referências
                        </p>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex items-center gap-3">
                    <input
                      type="text"
                      value={promptImageUrl}
                      onChange={(e) => setPromptImageUrl(e.target.value)}
                      placeholder="https://i.imgur.com/exemplo.jpg"
                      className="flex-1 bg-[#030306] border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/25 focus:outline-none focus:border-[#00e5ff]"
                    />
                    {promptImageUrl.trim() && (
                      <div className="w-12 h-14 rounded-xl overflow-hidden border border-white/15 bg-black shrink-0">
                        <img
                          src={promptImageUrl.trim()}
                          alt="Miniatura"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Nome do Prompt + Categoria */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="text-xs font-bold text-white/70 uppercase tracking-wider block mb-1.5">
                  Nome do Prompt *
                </label>
                <input
                  type="text"
                  required
                  value={promptTitle}
                  onChange={(e) => setPromptTitle(e.target.value)}
                  placeholder="Ex: MOVIMENTO DE TECIDO REALISTA"
                  className="w-full bg-[#030306] border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/25 focus:outline-none focus:border-[#00e5ff]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="text-xs font-bold text-white/70 uppercase tracking-wider">
                    Tópico / Categoria
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowNewTopicForm((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#00e5ff] hover:text-white transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {showNewTopicForm ? 'Fechar' : 'Novo Tópico'}
                  </button>
                </div>
                <select
                  value={promptCategory}
                  onChange={(e) => setPromptCategory(e.target.value)}
                  className="w-full bg-[#030306] border border-white/10 rounded-xl px-3.5 py-3 text-sm text-white focus:outline-none focus:border-[#00e5ff]"
                >
                  {allPromptCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Criar Novo Tópico de Prompt (Global para Todos) */}
            {showNewTopicForm && (
              <div className="bg-[#030306] border border-[#00e5ff]/30 rounded-2xl p-3.5 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-[#00e5ff]">
                  <FolderPlus className="w-4 h-4" />
                  <span>Criar Novo Tópico na Biblioteca de Prompts</span>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={newTopicLabel}
                    onChange={(e) => setNewTopicLabel(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleCreatePromptTopic();
                      }
                    }}
                    placeholder="Ex: Achadinhos, Beleza, Casa & Cozinha..."
                    className="flex-1 bg-[#08080e] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-white/25 focus:outline-none focus:border-[#00e5ff]"
                  />
                  <button
                    type="button"
                    onClick={handleCreatePromptTopic}
                    disabled={creatingTopic}
                    className="px-4 py-2.5 rounded-xl bg-[#00e5ff] hover:bg-[#00c8e0] text-black font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    {creatingTopic ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                    Criar Tópico
                  </button>
                </div>
              </div>
            )}

            {(globalState.customPromptTopics || []).length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-white/40 mr-1">
                  Tópicos criados:
                </span>
                {globalState.customPromptTopics.map((topic) => (
                  <span
                    key={topic.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#00e5ff]/10 border border-[#00e5ff]/30 text-[#00e5ff] text-[11px] font-bold"
                  >
                    {topic.label}
                    <button
                      type="button"
                      onClick={() => handleDeletePromptTopic(topic.id)}
                      title="Remover tópico"
                      className="text-white/50 hover:text-red-400 transition-colors cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {/* Prompt (para o usuário copiar) */}
            <div>
              <label className="text-xs font-bold text-white/70 uppercase tracking-wider block mb-1.5">
                {promptMediaType === 'image'
                  ? 'Prompt (Opcional — deixe vazio para ser apenas download de imagem)'
                  : 'Prompt (para o usuário copiar) *'}
              </label>
              <textarea
                required={promptMediaType === 'video'}
                rows={4}
                value={promptText}
                onChange={(e) => setPromptText(e.target.value)}
                placeholder={
                  promptMediaType === 'image'
                    ? 'Opcional: cole um prompt caso queira que o card também tenha botão de copiar...'
                    : 'Cole aqui o prompt completo que o aluno irá copiar...'
                }
                className="w-full bg-[#030306] border border-white/10 rounded-xl p-3.5 text-sm text-white placeholder:text-white/25 focus:outline-none focus:border-[#00e5ff] resize-y"
              />
            </div>

            {/* Descrição curta (opcional) */}
            <div>
              <label className="text-xs font-bold text-white/70 uppercase tracking-wider block mb-1.5">
                Descrição Curta (Opcional)
              </label>
              <input
                type="text"
                value={promptDesc}
                onChange={(e) => setPromptDesc(e.target.value)}
                placeholder="Se deixar vazio, o card mostrará o início do próprio prompt"
                className="w-full bg-[#030306] border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/25 focus:outline-none focus:border-[#00e5ff]"
              />
            </div>

            {promptFeedback && (
              <div
                className={`rounded-xl p-3.5 text-xs font-medium flex items-center gap-2.5 border ${
                  promptFeedback.type === 'ok'
                    ? 'bg-[#00ff66]/10 border-[#00ff66]/30 text-[#00ff66]'
                    : 'bg-red-500/10 border-red-500/30 text-red-400'
                }`}
              >
                {promptFeedback.type === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{promptFeedback.msg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={publishingPrompt}
              className="w-full py-3.5 rounded-xl bg-[#00e5ff] hover:bg-[#00c8e0] text-black font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 shadow-[0_0_25px_rgba(0,229,255,0.25)] transition-all cursor-pointer disabled:opacity-50"
            >
              {publishingPrompt ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Publicando Prompt...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Publicar Prompt para Todos
                </>
              )}
            </button>
          </form>

          {/* Lista de Prompts Publicados pelo ADM */}
          <div className="pt-4 border-t border-white/10">
            <h3 className="text-xs font-black uppercase tracking-widest text-white/45 mb-3">
              Prompts Publicados pelo ADM ({globalState.admPrompts.length})
            </h3>
            {globalState.admPrompts.length === 0 ? (
              <p className="text-xs text-white/35 bg-[#030306] border border-white/5 rounded-xl p-4 text-center">
                Nenhum prompt extra publicado ainda. Os prompts adicionados aparecerão aqui e na Biblioteca de Prompts.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                {globalState.admPrompts.map((pr) => (
                  <div
                    key={pr.id}
                    className="flex items-center justify-between gap-3 bg-[#030306] border border-white/10 rounded-xl p-2.5"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-14 rounded-lg overflow-hidden bg-black border border-white/10 shrink-0 relative flex items-center justify-center">
                        {getPromptPosterUrl(pr) ? (
                          <img
                            src={getPromptPosterUrl(pr)}
                            alt={pr.title}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Film className="w-4 h-4 text-white/30" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">{pr.title}</p>
                        <p className="text-[11px] text-[#00e5ff]">
                          {getCategoryLabel(pr.category, globalState.customPromptTopics)}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveAdmPrompt(pr.id)}
                      className="px-2.5 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-400 text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remover
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* =====================================================================
          LINHA 2: LARGURA TOTAL COM 2 COLUNAS INTERNAS (CADASTRAR USUÁRIO | LISTA BUSCÁVEL)
      ===================================================================== */}
      <div className="bg-[#08080e] border border-white/10 rounded-3xl p-6 md:p-8 shadow-2xl">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
          {/* Esquerda: Formulário Cadastrar Usuário Manualmente */}
          <div>
            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 rounded-xl bg-[#00e5ff]/15 border border-[#00e5ff]/30 flex items-center justify-center text-[#00e5ff]">
                <UserPlus className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-black text-white">Cadastrar Usuário Manualmente</h2>
                <p className="text-xs text-white/45">
                  Autoriza o e-mail na tabela de compras e já cria a conta com a senha definida
                </p>
              </div>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-4">
              <div>
                <label className="text-xs font-bold text-white/70 uppercase tracking-wider block mb-1.5">
                  E-mail do Aluno
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-white/40 absolute left-4 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="cliente@gmail.com"
                    className="w-full bg-[#030306] border border-white/10 rounded-xl pl-11 pr-4 py-3.5 text-sm text-white placeholder:text-white/25 focus:outline-none focus:border-[#00e5ff]"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-white/70 uppercase tracking-wider">
                    Senha de Acesso
                  </label>
                  <button
                    type="button"
                    onClick={() => setPassword('mvz2026k')}
                    className="text-[11px] font-bold text-[#00e5ff] hover:underline cursor-pointer"
                  >
                    Preencher senha padrão (mvz2026k)
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-white/40 absolute left-4 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo de 6 caracteres"
                    className="w-full bg-[#030306] border border-white/10 rounded-xl pl-11 pr-4 py-3.5 text-sm text-white placeholder:text-white/25 focus:outline-none focus:border-[#00e5ff]"
                  />
                </div>
              </div>

              {userErrorMsg && (
                <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-3.5 flex items-start gap-2.5 text-red-400 text-xs font-medium">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{userErrorMsg}</span>
                </div>
              )}

              {userSuccessData && (
                <div className="bg-[#00ff66]/10 border border-[#00ff66]/30 rounded-xl p-4 space-y-3">
                  <div className="flex items-center gap-2 text-[#00ff66] font-bold text-sm">
                    <CheckCircle2 className="w-5 h-5 shrink-0" />
                    <span>Usuário liberado e cadastrado com sucesso!</span>
                  </div>
                  <div className="bg-black/40 rounded-lg p-3 text-xs text-white/80 space-y-1 font-mono">
                    <div>
                      E-mail: <strong className="text-white">{userSuccessData.email}</strong>
                    </div>
                    <div>
                      Senha: <strong className="text-[#00e5ff]">{userSuccessData.password}</strong>
                    </div>
                  </div>
                  {userSuccessData.note && (
                    <p className="text-[11px] text-amber-300/90 leading-relaxed">{userSuccessData.note}</p>
                  )}
                  <button
                    type="button"
                    onClick={handleCopyCredentials}
                    className="w-full py-2.5 px-4 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    {copiedUser ? (
                      <>
                        <Check className="w-4 h-4 text-[#00ff66]" />
                        Dados Copiados!
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        Copiar Mensagem com Login e Senha
                      </>
                    )}
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={loadingUser}
                className="w-full py-4 rounded-xl bg-[#00e5ff] hover:bg-[#00c8e0] text-black font-black text-xs uppercase tracking-widest transition-all flex items-center justify-center gap-2 shadow-[0_0_25px_rgba(0,229,255,0.25)] disabled:opacity-50 cursor-pointer"
              >
                {loadingUser ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Cadastrando e Liberando...
                  </>
                ) : (
                  <>
                    <UserPlus className="w-4 h-4" />
                    Adicionar Usuário
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Direita: Lista Buscável dos Usuários Cadastrados */}
          <div>
            <div className="flex items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2.5">
                <Users className="w-5 h-5 text-[#00e5ff]" />
                <div>
                  <h2 className="text-lg font-black text-white">Usuários Cadastrados</h2>
                  <p className="text-xs text-white/45">
                    {filteredUsersList.length} de {allUsersList.length} usuários encontrados
                  </p>
                </div>
              </div>
            </div>

            <div className="relative mb-4">
              <Search className="w-4 h-4 text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={userSearchQuery}
                onChange={(e) => setUserSearchQuery(e.target.value)}
                placeholder="Buscar aluno por e-mail..."
                className="w-full bg-[#030306] border border-white/10 rounded-xl pl-10 pr-9 py-3 text-sm text-white placeholder:text-white/25 focus:outline-none focus:border-[#00e5ff]"
              />
              {userSearchQuery && (
                <button
                  type="button"
                  onClick={() => setUserSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="bg-[#030306] border border-white/10 rounded-2xl p-3 max-h-[340px] overflow-y-auto space-y-2">
              {filteredUsersList.slice(0, 120).map((u, idx) => (
                <div
                  key={`${u.email}-${idx}`}
                  className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#08080e] border border-white/5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-white truncate">{u.email}</span>
                      {u.email === ADMIN_EMAIL && (
                        <span className="px-2 py-0.5 rounded bg-[#00e5ff]/20 text-[#00e5ff] text-[9px] font-black uppercase">
                          ADM
                        </span>
                      )}
                      {u.isManual && (
                        <span className="px-2 py-0.5 rounded bg-[#00ff66]/15 text-[#00ff66] text-[9px] font-black uppercase">
                          Manual
                        </span>
                      )}
                    </div>
                    {u.password && (
                      <span className="text-[11px] text-white/40 font-mono">Senha: {u.password}</span>
                    )}
                  </div>
                  <span className="text-[10px] text-white/35 shrink-0">{u.createdAt}</span>
                </div>
              ))}
              {filteredUsersList.length === 0 && (
                <p className="text-xs text-white/35 text-center py-8">
                  Nenhum usuário encontrado para "{userSearchQuery}".
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
