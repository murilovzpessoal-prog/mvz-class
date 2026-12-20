import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  BrainCircuit,
  Search,
  Copy,
  Check,
  Trash2,
  Sparkles,
  Heart,
  X,
  Download,
  RotateCcw,
  Film,
  Youtube,
  Play
} from 'lucide-react';
import { defaultPromptsData, type PromptItem } from '../data/prompts';
import { resolveLocalPromptAsset } from '../data/promptAssets';
import { LoopVideo } from '../components/LoopVideo';
import {
  getCachedGlobalState,
  syncGlobalStateFromCloud,
  deleteGlobalPrompt,
  restoreGlobalDefaultPrompts,
  isCurrentUserAdmin,
  type CustomPromptTopic
} from '../lib/globalStore';

const CATEGORIES = [
  { id: 'all', label: 'Todos' },
  { id: 'animacoes', label: 'Animações' },
  { id: 'imagens', label: 'Imagens' },
  { id: 'ambientes', label: 'Ambientes' },
  { id: 'trocas', label: 'Trocas' },
  { id: 'influenciadoras', label: 'Influenciadoras' },
  { id: 'ritmico', label: 'YouTube Create' },
  { id: 'pov', label: 'POV' },
  { id: 'cabide', label: 'Cabide' },
  { id: 'boomerang', label: 'Boomerang' },
  { id: 'plus-size', label: 'Plus Size' },
  { id: 'one-prompt', label: 'One Prompt' },
  { id: 'mirror-no-face', label: 'Mirror No Face' },
  { id: 'no-face', label: 'No Face' },
  { id: 'favorites', label: 'Favoritos' }
];

export function getCategoryLabel(cat: string, customTopics: CustomPromptTopic[] = []): string {
  const customMatch = customTopics.find((t) => t.id === cat);
  if (customMatch) return customMatch.label;

  const map: Record<string, string> = {
    animacoes: 'Animações',
    selfie: 'Imagens',
    imagens: 'Imagens',
    influencer: 'Influenciadoras',
    'influencer-corredora': 'Corredora',
    'influencer-academia': 'Academia',
    'influencer-produto': 'Produto',
    'influencer-podcast': 'Podcast',
    ritmico: 'YouTube Create',
    apresentacao: 'Flow',
    transicao: 'Transição',
    destaque: 'Grok',
    pov: 'POV',
    cabide: 'Cabide',
    boomerang: 'Boomerang',
    'plus-size': 'Plus Size',
    'one-prompt': 'One Prompt',
    'mirror-no-face': 'Mirror No Face',
    'no-face': 'No Face',
    ambientes: 'Ambientes',
    trocas: 'Trocas',
    influenciadoras: 'Influenciadoras'
  };
  return map[cat] || cat;
}

// Detecta se o item possui um vídeo real (.mp4 / link de vídeo) ou se contém apenas uma imagem (.jpg/.png/data:image/mvzvault)
export function isRealVideoPrompt(prompt: PromptItem): boolean {
  const rawUrl = (prompt.videoUrl || '').trim();
  if (!rawUrl) return false;
  if (rawUrl.includes('assets/')) return false;
  if (rawUrl.startsWith('data:image/') || rawUrl.startsWith('mvzvault:')) return false;
  if (/\.(jpe?g|png|webp|avif|svg)(\?.*)?$/i.test(rawUrl)) return false;
  if (/\.mp4(\?.*)?$/i.test(rawUrl) || /\.webm(\?.*)?$/i.test(rawUrl) || /\.gifv(\?.*)?$/i.test(rawUrl)) {
    return true;
  }
  return false;
}

// Obtém a URL da imagem ou capa (resolvendo imagens locais de Ambientes/Trocas/Influenciadoras e capas .jpg do Imgur)
export function getPromptPosterUrl(prompt: PromptItem): string {
  const thumb = resolveLocalPromptAsset(prompt.thumbnailUrl);
  if (thumb && !/\.mp4(\?.*)?$/i.test(thumb)) {
    return thumb;
  }

  const vid = resolveLocalPromptAsset(prompt.videoUrl);
  if (
    vid &&
    (vid.startsWith('data:image/') ||
      vid.startsWith('mvzvault:') ||
      /\.(jpe?g|png|webp|avif|svg)(\?.*)?$/i.test(vid))
  ) {
    return vid;
  }

  // Se for vídeo do Imgur (https://i.imgur.com/ID.mp4), o Imgur fornece a miniatura oficial em https://i.imgur.com/ID.jpg
  const imgurMp4Match = vid.match(/https?:\/\/i\.imgur\.com\/([a-zA-Z0-9]+)\.mp4/i);
  if (imgurMp4Match && imgurMp4Match[1]) {
    return `https://i.imgur.com/${imgurMp4Match[1]}.jpg`;
  }

  return thumb || '';
}

interface PromptCardProps {
  prompt: PromptItem;
  categoryLabel: string;
  index: number;
  isFav: boolean;
  isAdmin: boolean;
  isCopied: boolean;
  isDownloading: boolean;
  isDeleting: boolean;
  onSelect: (prompt: PromptItem) => void;
  onCopy: (e: React.MouseEvent, prompt: PromptItem) => void;
  onDownload: (e: React.MouseEvent, prompt: PromptItem) => void;
  onToggleFavorite: (e: React.MouseEvent, id: string) => void;
  onDelete: (e: React.MouseEvent, prompt: PromptItem) => void;
}

// Card isolado com React.memo: passar o mouse em um card NÃO re-renderiza os outros cards da página (zero lag)
const PromptCard = React.memo(function PromptCard({
  prompt,
  categoryLabel,
  index,
  isFav,
  isAdmin,
  isCopied,
  isDownloading,
  isDeleting,
  onSelect,
  onCopy,
  onDownload,
  onToggleFavorite,
  onDelete
}: PromptCardProps) {
  const [isHovered, setIsHovered] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const hoverTimeoutRef = useRef<number | null>(null);

  const hasVideo = useMemo(() => isRealVideoPrompt(prompt), [prompt]);
  const posterUrl = useMemo(() => getPromptPosterUrl(prompt), [prompt]);

  const handleMouseEnter = () => {
    if (!hasVideo) return;
    if (hoverTimeoutRef.current) window.clearTimeout(hoverTimeoutRef.current);
    hoverTimeoutRef.current = window.setTimeout(() => {
      setIsHovered(true);
    }, 60);
  };

  const handleMouseLeave = () => {
    if (hoverTimeoutRef.current) {
      window.clearTimeout(hoverTimeoutRef.current);
      hoverTimeoutRef.current = null;
    }
    if (isHovered) {
      setIsHovered(false);
      setVideoReady(false);
    }
  };

  useEffect(() => {
    return () => {
      if (hoverTimeoutRef.current) window.clearTimeout(hoverTimeoutRef.current);
    };
  }, []);

  const isAmbiente = prompt.category === 'ambientes';
  const isInfluenciadora = prompt.category === 'influenciadoras';
  const isDownloadOnlyCard = Boolean(prompt.isDownloadOnly) || isInfluenciadora;

  const displayTitle =
    isAmbiente && prompt.title === 'Ambiente'
      ? `Ambiente ${String((index % 20) + 1).padStart(2, '0')}`
      : isInfluenciadora && prompt.title === 'Influencer'
      ? `Influenciadora ${String((index % 20) + 1).padStart(2, '0')}`
      : prompt.title;

  const previewText =
    prompt.desc && prompt.desc.trim()
      ? prompt.desc.trim()
      : (prompt.promptText || '').slice(0, 140);

  return (
    <div
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onClick={() => onSelect(prompt)}
      className="group relative bg-[#08080d] border border-white/10 hover:border-[#00e5ff]/45 rounded-[22px] overflow-hidden flex flex-col justify-between transition-transform duration-200 hover:-translate-y-1 cursor-pointer"
    >
      {/* Área de Mídia (9:14 Vertical) */}
      <div className="relative w-full aspect-[9/14] bg-[#040407] overflow-hidden">
        {/* Imagem / Capa estática */}
        {posterUrl ? (
          <img
            src={posterUrl}
            alt={displayTitle}
            loading={index < 8 ? 'eager' : 'lazy'}
            decoding="async"
            referrerPolicy="no-referrer"
            className={`w-full h-full transition-opacity duration-300 ${
              prompt.isContain ? 'object-contain bg-black' : 'object-cover'
            } ${hasVideo && isHovered && videoReady ? 'opacity-0' : 'opacity-100'}`}
          />
        ) : hasVideo && prompt.videoUrl ? (
          <video
            src={`${prompt.videoUrl}#t=0.001`}
            muted
            playsInline
            preload="metadata"
            // @ts-expect-error referrerPolicy supported in browsers
            referrerPolicy="no-referrer"
            className={`w-full h-full ${prompt.isContain ? 'object-contain bg-black' : 'object-cover'}`}
          />
        ) : null}

        {/* Vídeo em loop ativado ao passar o mouse (hover) */}
        {hasVideo && isHovered && prompt.videoUrl && (
          <div className="absolute inset-0 z-10">
            <LoopVideo
              src={prompt.videoUrl}
              poster={posterUrl}
              isContain={prompt.isContain}
              className="w-full h-full"
              onStatusChange={(st) => {
                if (st === 'ready') setVideoReady(true);
              }}
            />
          </div>
        )}

        {/* Indicador de vídeo no canto inferior direito da mídia */}
        {hasVideo && !isHovered && (
          <div className="absolute bottom-3 right-3 z-10 w-7 h-7 rounded-full bg-black/75 border border-white/15 flex items-center justify-center text-white/85 pointer-events-none">
            <Play className="w-3.5 h-3.5 fill-current translate-x-[0.5px]" />
          </div>
        )}

        {/* Gradiente inferior */}
        <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#08080d] to-transparent pointer-events-none z-10" />

        {/* Badges Superiores Esquerdos */}
        <div className="absolute top-3 left-3 z-20 flex flex-wrap items-center gap-1.5">
          {(prompt.isNew || prompt.isCustom) && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#00e5ff] text-black text-[9px] font-black uppercase tracking-widest">
              <Sparkles className="w-2.5 h-2.5" />
              Novo
            </span>
          )}
          {prompt.youtubeCreate && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-600 text-white text-[9px] font-black uppercase tracking-wider">
              <Youtube className="w-3 h-3" />
              YTB
            </span>
          )}
          <span className="px-2.5 py-1 rounded-full bg-black/80 border border-white/15 text-white text-[9px] font-bold uppercase tracking-wider">
            {categoryLabel}
          </span>
        </div>

        {/* Botões Superiores Direitos: Download Rápido (Ambientes/Influenciadoras), Favoritar e Excluir ADM */}
        <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5">
          {isAdmin && (
            <button
              type="button"
              onClick={(e) => onDelete(e, prompt)}
              disabled={isDeleting}
              title="Excluir prompt para todos os usuários"
              className="px-2.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1 shadow-md transition-colors cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="w-3 h-3" />
              {isDeleting ? '...' : 'Excluir'}
            </button>
          )}

          {(isAmbiente || isInfluenciadora || isDownloadOnlyCard) && (
            <button
              type="button"
              onClick={(e) => onDownload(e, prompt)}
              title="Baixar imagem"
              className="w-8 h-8 rounded-full bg-black/80 hover:bg-[#00e5ff] text-white hover:text-black border border-white/20 flex items-center justify-center transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={(e) => onToggleFavorite(e, prompt.id)}
            title="Favoritar"
            className={`w-8 h-8 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
              isFav
                ? 'bg-[#ff007f]/25 border-[#ff007f] text-[#ff007f]'
                : 'bg-black/75 border-white/15 text-white/75 hover:text-white'
            }`}
          >
            <Heart className="w-4 h-4" fill={isFav ? 'currentColor' : 'none'} />
          </button>
        </div>
      </div>

      {/* Rodapé do Card: Título, Descrição e Botões de Ação */}
      <div className="p-4 pt-3 flex flex-col justify-between flex-1 bg-[#08080d] relative z-20">
        <div>
          <h3 className="font-black text-sm md:text-base text-white group-hover:text-[#00e5ff] transition-colors line-clamp-1 mb-1">
            {displayTitle}
          </h3>
          <p className="text-[11px] text-white/55 line-clamp-2 leading-relaxed mb-3.5">
            {previewText}
          </p>
        </div>

        {/* Na aba Ambientes: exibe TANTO o botão de Baixar Ambiente quanto o de Copiar Prompt */}
        {isAmbiente ? (
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={(e) => onDownload(e, prompt)}
              disabled={isDownloading}
              className="w-full py-2.5 px-3 rounded-xl bg-[#00e5ff] hover:bg-[#00c8e0] text-black font-black text-[11px] uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {isDownloading ? 'Baixando...' : 'Baixar Ambiente'}
            </button>
            {prompt.promptText && (
              <button
                type="button"
                onClick={(e) => onCopy(e, prompt)}
                className={`w-full py-2 px-3 rounded-xl font-bold text-[10px] uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  isCopied
                    ? 'bg-[#00ff66] text-black'
                    : 'bg-white/8 hover:bg-white/15 text-white/85 border border-white/15'
                }`}
              >
                {isCopied ? (
                  <>
                    <Check className="w-3 h-3" />
                    Prompt Copiado!
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    Copiar Prompt de Ambiente
                  </>
                )}
              </button>
            )}
          </div>
        ) : isDownloadOnlyCard ? (
          <button
            type="button"
            onClick={(e) => onDownload(e, prompt)}
            disabled={isDownloading}
            className="w-full py-2.5 px-4 rounded-xl bg-[#00e5ff] hover:bg-[#00c8e0] text-black font-black text-[11px] uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {isDownloading ? 'Baixando...' : 'Baixar Imagem'}
          </button>
        ) : (
          <button
            type="button"
            onClick={(e) => onCopy(e, prompt)}
            className={`w-full py-2.5 px-4 rounded-xl font-black text-[11px] uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              isCopied
                ? 'bg-[#00ff66] text-black'
                : 'bg-[#00e5ff]/15 hover:bg-[#00e5ff] text-[#00e5ff] hover:text-black border border-[#00e5ff]/30'
            }`}
          >
            {isCopied ? (
              <>
                <Check className="w-3.5 h-3.5" />
                Prompt Copiado!
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Copiar Prompt
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
});

const PAGE_BATCH_SIZE = 24;

export function BibliotecaPrompts() {
  const [globalState, setGlobalState] = useState(() => getCachedGlobalState());
  const [isAdmin, setIsAdmin] = useState(() => isCurrentUserAdmin());
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_BATCH_SIZE);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [activeModalPrompt, setActiveModalPrompt] = useState<PromptItem | null>(null);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('mvz_favorites');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    setIsAdmin(isCurrentUserAdmin());
    const refreshFromCloud = () => {
      syncGlobalStateFromCloud().then((state) => {
        setGlobalState(state);
      });
    };
    refreshFromCloud();

    const handleUpdate = (e: Event) => {
      const custom = e as CustomEvent;
      if (custom.detail) {
        setGlobalState(custom.detail);
      } else {
        setGlobalState(getCachedGlobalState());
      }
      setIsAdmin(isCurrentUserAdmin());
    };

    window.addEventListener('mvz-global-store-updated', handleUpdate);
    window.addEventListener('focus', refreshFromCloud);
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshFromCloud();
      }
    }, 15000);
    return () => {
      window.removeEventListener('mvz-global-store-updated', handleUpdate);
      window.removeEventListener('focus', refreshFromCloud);
      window.clearInterval(interval);
    };
  }, []);

  // Reseta a paginação progressiva ao trocar de aba ou busca
  useEffect(() => {
    setVisibleCount(PAGE_BATCH_SIZE);
  }, [selectedCategory, searchQuery]);

  const { customPrompts, basePrompts } = useMemo(() => {
    const hiddenSet = new Set((globalState.hiddenPromptIds || []).map(String));
    const custom = (globalState.admPrompts || [])
      .filter((p) => !hiddenSet.has(String(p.id)))
      .map((p) => ({ ...p, isNew: true, isCustom: true }));

    const customIds = new Set(custom.map((p) => String(p.id)));
    const base = defaultPromptsData.filter(
      (p) => !hiddenSet.has(String(p.id)) && !customIds.has(String(p.id))
    );

    return { customPrompts: custom, basePrompts: base };
  }, [globalState]);

  const filteredPrompts = useMemo(() => {
    let list: PromptItem[] = [];

    if (selectedCategory === 'all') {
      const normalBase = basePrompts.filter(
        (p) =>
          p.category !== 'pov' &&
          p.category !== 'one-prompt' &&
          p.category !== 'no-face' &&
          p.category !== 'mirror-no-face'
      );
      const videos = normalBase.filter((p) => isRealVideoPrompt(p));
      const images = normalBase.filter((p) => !isRealVideoPrompt(p));
      const mixed: PromptItem[] = [];
      let vi = 0;
      let ii = 0;
      while (vi < videos.length || ii < images.length) {
        if (vi < videos.length) mixed.push(videos[vi++]);
        if (ii < images.length) mixed.push(images[ii++]);
      }
      list = [...customPrompts, ...mixed];
    } else if (selectedCategory === 'favorites') {
      const all = [...customPrompts, ...basePrompts];
      list = all.filter((p) => favorites.includes(p.id));
    } else if (selectedCategory === 'ritmico') {
      const all = [...customPrompts, ...basePrompts];
      list = all.filter((p) => p.youtubeCreate || p.category === 'ritmico');
    } else if (selectedCategory === 'animacoes') {
      const customAnim = customPrompts.filter((p) => p.category === 'animacoes');
      const baseAnim = basePrompts.filter(
        (p) =>
          isRealVideoPrompt(p) &&
          p.category !== 'pov' &&
          p.category !== 'one-prompt' &&
          p.category !== 'no-face' &&
          p.category !== 'mirror-no-face'
      );
      list = [...customAnim, ...baseAnim];
    } else if (selectedCategory === 'imagens') {
      const customImg = customPrompts.filter((p) => p.category === 'imagens' || p.category === 'selfie');
      const baseImg = basePrompts.filter(
        (p) =>
          !isRealVideoPrompt(p) &&
          p.category !== 'pov' &&
          p.category !== 'one-prompt'
      );
      list = [...customImg, ...baseImg];
    } else {
      const all = [...customPrompts, ...basePrompts];
      list = all.filter((p) => p.category === selectedCategory);
    }

    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;

    return list.filter((p) => {
      const text = `${p.title} ${p.desc || ''} ${p.promptText || ''} ${p.category || ''}`.toLowerCase();
      return text.includes(q);
    });
  }, [customPrompts, basePrompts, selectedCategory, searchQuery, favorites]);

  const visiblePrompts = useMemo(
    () => filteredPrompts.slice(0, visibleCount),
    [filteredPrompts, visibleCount]
  );

  // Carregamento progressivo automático ao rolar a página (elimina qualquer travamento de DOM grande)
  useEffect(() => {
    const node = loadMoreRef.current;
    if (!node || visibleCount >= filteredPrompts.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) => Math.min(prev + PAGE_BATCH_SIZE, filteredPrompts.length));
        }
      },
      { rootMargin: '600px' }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [visibleCount, filteredPrompts.length]);

  const handleCopyPrompt = useCallback((e: React.MouseEvent, prompt: PromptItem) => {
    e.stopPropagation();
    const textToCopy = prompt.promptText || prompt.desc || '';
    if (!textToCopy) return;
    navigator.clipboard.writeText(textToCopy);
    setCopiedId(prompt.id);
    setTimeout(() => setCopiedId((prev) => (prev === prompt.id ? null : prev)), 2000);
  }, []);

  const handleDownloadImage = useCallback(async (e: React.MouseEvent, prompt: PromptItem) => {
    e.stopPropagation();
    const imageUrl = getPromptPosterUrl(prompt);
    if (!imageUrl) return;
    setDownloadingId(prompt.id);
    try {
      const response = await fetch(imageUrl, { referrerPolicy: 'no-referrer' });
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      const safeName = `${prompt.title.toLowerCase().replace(/\s+/g, '-')}-${prompt.id}.jpg`;
      link.download = safeName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 250);
    } catch {
      const link = document.createElement('a');
      link.href = imageUrl;
      link.target = '_blank';
      link.download = `${prompt.title.toLowerCase().replace(/\s+/g, '-')}.jpg`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } finally {
      setDownloadingId(null);
    }
  }, []);

  const handleToggleFavorite = useCallback((e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setFavorites((prev) => {
      const next = prev.includes(id) ? prev.filter((f) => f !== id) : [...prev, id];
      try {
        localStorage.setItem('mvz_favorites', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleDeletePrompt = useCallback(
    async (e: React.MouseEvent, prompt: PromptItem) => {
      e.stopPropagation();
      if (!isAdmin) return;
      setDeletingId(prompt.id);
      try {
        const next = await deleteGlobalPrompt(prompt.id);
        setGlobalState(next);
        setActiveModalPrompt((curr) => (curr?.id === prompt.id ? null : curr));
      } catch (err: any) {
        alert(err?.message || 'Erro ao excluir prompt.');
      } finally {
        setDeletingId(null);
      }
    },
    [isAdmin]
  );

  const handleRestoreDefaults = async () => {
    if (!isAdmin) return;
    setRestoring(true);
    try {
      const next = await restoreGlobalDefaultPrompts();
      setGlobalState(next);
    } catch (err: any) {
      alert(err?.message || 'Erro ao restaurar prompts padrão.');
    } finally {
      setRestoring(false);
    }
  };

  const allCategories = useMemo(() => {
    const customs = (globalState.customPromptTopics || []).map((t) => ({
      id: t.id,
      label: t.label,
      isCustomTopic: true
    }));
    return [CATEGORIES[0], ...customs, ...CATEGORIES.slice(1)];
  }, [globalState.customPromptTopics]);

  return (
    <div className="w-full max-w-7xl mx-auto pb-16">
      {/* Header */}
      <div className="mb-10 relative">
        <div className="relative z-10 flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-white/5 border border-white/10 mb-5">
              <BrainCircuit className="w-4 h-4 text-[#00e5ff]" />
              <span className="text-[10px] md:text-xs font-bold tracking-widest text-white/80 uppercase">
                Material Exclusivo • IA & Movimentos
              </span>
            </div>

            <h1 className="text-4xl md:text-5xl lg:text-6xl font-black text-white tracking-tighter mb-3 leading-[1.05]">
              Biblioteca de{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#00e5ff] to-[#ff007f]">
                Prompts
              </span>
            </h1>

            <p className="text-white/60 text-sm md:text-base max-w-2xl font-medium leading-relaxed">
              Passe o mouse sobre os cards de vídeo para assistir ao movimento em loop, baixe ambientes e influenciadoras ou copie o prompt direto com 1 clique.
            </p>
          </div>

          {isAdmin && globalState.hiddenPromptIds.length > 0 && (
            <button
              onClick={handleRestoreDefaults}
              disabled={restoring}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-bold transition-all cursor-pointer shrink-0"
            >
              <RotateCcw className={`w-4 h-4 ${restoring ? 'animate-spin' : ''}`} />
              Restaurar padrão excluído(s) ({globalState.hiddenPromptIds.length})
            </button>
          )}
        </div>
      </div>

      {/* Search & Category Chips */}
      <div className="mb-8 space-y-4">
        <div className="relative max-w-xl">
          <Search className="w-4 h-4 text-white/40 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Pesquisar por título ou descrição de prompt..."
            className="w-full bg-[#09090f] border border-white/10 rounded-2xl pl-11 pr-10 py-3.5 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-[#00e5ff]/60 transition-colors"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-white/40 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-hide">
          {allCategories.map((cat) => {
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-colors cursor-pointer border ${
                  active
                    ? 'bg-[#00e5ff] text-black border-[#00e5ff]'
                    : 'bg-white/5 text-white/70 border-white/10 hover:bg-white/10 hover:text-white'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Prompts Grid */}
      {filteredPrompts.length === 0 ? (
        <div className="bg-[#08080c] border border-white/10 rounded-3xl p-12 text-center">
          <Film className="w-10 h-10 text-white/25 mx-auto mb-3" />
          <h3 className="text-lg font-bold text-white mb-1">Nenhum prompt encontrado</h3>
          <p className="text-xs text-white/50 mb-4">
            Tente ajustar a busca ou trocar a categoria selecionada.
          </p>
          <button
            onClick={() => {
              setSelectedCategory('all');
              setSearchQuery('');
            }}
            className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white"
          >
            Limpar Filtros
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
            {visiblePrompts.map((prompt, index) => (
              <PromptCard
                key={prompt.id}
                prompt={prompt}
                categoryLabel={getCategoryLabel(prompt.category, globalState.customPromptTopics)}
                index={index}
                isFav={favorites.includes(prompt.id)}
                isAdmin={isAdmin}
                isCopied={copiedId === prompt.id}
                isDownloading={downloadingId === prompt.id}
                isDeleting={deletingId === prompt.id}
                onSelect={setActiveModalPrompt}
                onCopy={handleCopyPrompt}
                onDownload={handleDownloadImage}
                onToggleFavorite={handleToggleFavorite}
                onDelete={handleDeletePrompt}
              />
            ))}
          </div>

          {visibleCount < filteredPrompts.length && (
            <div ref={loadMoreRef} className="mt-10 flex justify-center">
              <button
                type="button"
                onClick={() =>
                  setVisibleCount((prev) => Math.min(prev + PAGE_BATCH_SIZE, filteredPrompts.length))
                }
                className="px-6 py-3 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-white/80 hover:text-white transition-colors cursor-pointer"
              >
                Carregar mais ({filteredPrompts.length - visibleCount} restantes)
              </button>
            </div>
          )}
        </>
      )}

      {/* Modal Completo (Vídeo roda em loop contínuo ou exibe imagem + download/cópia) */}
      {activeModalPrompt && (
        <div
          className="fixed inset-0 z-[100] bg-black/85 flex items-center justify-center p-4"
          onClick={() => setActiveModalPrompt(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#090910] border border-white/15 rounded-3xl max-w-3xl w-full max-h-[90vh] overflow-hidden flex flex-col md:flex-row shadow-2xl"
          >
            {/* Left Media Preview */}
            <div className="w-full md:w-2/5 bg-black relative aspect-[9/12] md:aspect-auto flex items-center justify-center overflow-hidden">
              {isRealVideoPrompt(activeModalPrompt) && activeModalPrompt.videoUrl ? (
                <LoopVideo
                  src={activeModalPrompt.videoUrl}
                  poster={getPromptPosterUrl(activeModalPrompt)}
                  isContain={activeModalPrompt.isContain}
                  className="w-full h-full"
                />
              ) : getPromptPosterUrl(activeModalPrompt) ? (
                <img
                  src={getPromptPosterUrl(activeModalPrompt)}
                  alt={activeModalPrompt.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              ) : null}
            </div>

            {/* Right Text & Actions */}
            <div className="flex-1 p-6 flex flex-col justify-between overflow-y-auto">
              <div>
                <div className="flex items-center justify-between gap-2 mb-4">
                  <div className="flex items-center gap-2">
                    {(activeModalPrompt.isNew || activeModalPrompt.isCustom) && (
                      <span className="px-2.5 py-1 rounded-full bg-[#00e5ff] text-black text-[9px] font-black uppercase tracking-widest">
                        Novo
                      </span>
                    )}
                    <span className="px-2.5 py-1 rounded-full bg-white/10 text-white/80 text-[10px] font-bold uppercase tracking-wider">
                      {getCategoryLabel(activeModalPrompt.category, globalState.customPromptTopics)}
                    </span>
                  </div>
                  <button
                    onClick={() => setActiveModalPrompt(null)}
                    className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white/60 hover:text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <h2 className="text-xl md:text-2xl font-black text-white mb-2">
                  {activeModalPrompt.title}
                </h2>
                {activeModalPrompt.desc && (
                  <p className="text-xs text-white/60 mb-4 leading-relaxed">
                    {activeModalPrompt.desc}
                  </p>
                )}

                {activeModalPrompt.promptText && (
                  <div className="bg-[#030306] border border-white/10 rounded-2xl p-4 max-h-64 overflow-y-auto mb-5">
                    <pre className="text-xs text-white/85 whitespace-pre-wrap font-mono leading-relaxed select-all">
                      {activeModalPrompt.promptText}
                    </pre>
                  </div>
                )}
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-3 pt-3 border-t border-white/10">
                {(activeModalPrompt.category === 'ambientes' ||
                  activeModalPrompt.category === 'influenciadoras' ||
                  activeModalPrompt.isDownloadOnly ||
                  !activeModalPrompt.promptText) && (
                  <button
                    type="button"
                    onClick={(e) => handleDownloadImage(e, activeModalPrompt)}
                    className="w-full py-3.5 px-5 rounded-xl bg-[#00e5ff] hover:bg-[#00c8e0] text-black font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    Baixar Imagem
                  </button>
                )}

                {activeModalPrompt.promptText && (
                  <button
                    type="button"
                    onClick={(e) => handleCopyPrompt(e, activeModalPrompt)}
                    className={`w-full py-3.5 px-5 rounded-xl font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                      activeModalPrompt.category === 'ambientes'
                        ? 'bg-white/10 hover:bg-white/15 text-white border border-white/15'
                        : 'bg-[#00e5ff] hover:bg-[#00c8e0] text-black'
                    }`}
                  >
                    {copiedId === activeModalPrompt.id ? (
                      <>
                        <Check className="w-4 h-4" />
                        Prompt Copiado!
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        Copiar Prompt Completo
                      </>
                    )}
                  </button>
                )}

                {isAdmin && (
                  <button
                    type="button"
                    onClick={(e) => handleDeletePrompt(e, activeModalPrompt)}
                    disabled={deletingId === activeModalPrompt.id}
                    className="w-full sm:w-auto py-3.5 px-5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                    Excluir
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
