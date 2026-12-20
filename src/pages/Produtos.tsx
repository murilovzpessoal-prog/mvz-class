import React, { useState, useEffect, useMemo } from 'react';
import { Package, ExternalLink, Trash2, Sparkles, RotateCcw, Tag } from 'lucide-react';
import {
  getCachedGlobalState,
  syncGlobalStateFromCloud,
  deleteGlobalProduct,
  restoreGlobalDefaultProducts,
  isCurrentUserAdmin,
  type GlobalProductItem
} from '../lib/globalStore';

export const defaultProdutosData: GlobalProductItem[] = [
  // 1. NOVOS PRODUTOS NO TOPO (Prioridade Máxima)
  {
    id: 21,
    name: 'CONJUNTO FEMININO FITNESS TOP E CALÇA LEGGING',
    link: 'https://vt.tiktok.com/ZS9ADHToDhTPh-qdCDt/',
    image: 'https://i.imgur.com/0FkLiB3.jpeg',
  },
  {
    id: 22,
    name: 'SAÍDA DE PRAIA CONJUNTO CROCHÊ TRICO',
    link: 'https://vt.tiktok.com/ZS9AD9M82xD3W-Uwpnp/',
    image: 'https://i.imgur.com/yPmBuKE.jpeg',
  },
  {
    id: 23,
    name: 'TOP CROPPED FEMININO FRENTE ÚNICA',
    link: 'https://vt.tiktok.com/ZS9AD9AHj3yTf-Devo0/',
    image: 'https://i.imgur.com/9QappSG.jpeg',
  },
  {
    id: 24,
    name: 'BLUSA CROPPED ALÇA FINA',
    link: 'https://vt.tiktok.com/ZS9AD9H8sbg7v-pAF4k/',
    image: 'https://i.imgur.com/CunT32T.jpeg',
  },
  {
    id: 25,
    name: 'MACAQUINHO FITNESS ALCINHA BLACKOUT',
    link: 'https://vt.tiktok.com/ZS9AD9tMUdFeY-NaUKz/',
    image: 'https://i.imgur.com/K1umUq5.jpeg',
  },
  {
    id: 26,
    name: 'SHORTS MODELADOR YOGA EMPINA BUMBUM',
    link: 'https://vt.tiktok.com/ZS9ADxeYx4efk-mPO2U/',
    image: 'https://i.imgur.com/VTTffov.jpeg',
  },
  {
    id: 27,
    name: 'VESTIDO MIDI FEMININO DE ALÇA EM RIBANA',
    link: 'https://vt.tiktok.com/ZS9ADx6VuEG51-b6uYw/',
    image: 'https://i.imgur.com/2cQbml3.jpeg',
  },
  {
    id: 28,
    name: 'TOP CROPPED SLIM FIT DECOTE COM AMARRAÇÃO',
    link: 'https://vt.tiktok.com/ZS9ADxfYNYUm2-Lmfz1/',
    image: 'https://i.imgur.com/aFmN5VH.jpeg',
  },
  {
    id: 29,
    name: 'BODY MAIÔ FEMININO BICOLOR ALCINHA',
    link: 'https://vt.tiktok.com/ZS9ADxT5oFN48-U8O0T/',
    image: 'https://i.imgur.com/DXiE0Et.jpeg',
  },
  {
    id: 30,
    name: 'VESTIDO SUPLEX PREMIUM LONGO',
    link: 'https://vt.tiktok.com/ZS9ADQ6NVp4AF-zmFWw/',
    image: 'https://i.imgur.com/V4UKuHz.jpeg',
  },
  {
    id: 31,
    name: 'SHORT FEMININO DUNA CINTURA ALTA',
    link: 'https://vt.tiktok.com/ZS9ADQDvfjCbM-2ooIc/',
    image: 'https://i.imgur.com/OJeBnvj.jpeg',
  },
  {
    id: 32,
    name: 'MACAQUINHO FEMININO FITNESS ZERO TRANSPARÊNCIA',
    link: 'https://vt.tiktok.com/ZS9AUSaHNefBT-o5xBk/',
    image: 'https://i.imgur.com/eTa5NFn.jpeg',
  },
  {
    id: 33,
    name: 'KIT COM 2 BLUSAS REGATA EFEITO SILICONE',
    link: 'https://vt.tiktok.com/ZS9AUSg2TWAUS-Cr0YV/',
    image: 'https://i.imgur.com/ycz30lp.jpeg',
  },
  {
    id: 34,
    name: 'CALÇA LEGGING FLARE FLANELADA',
    link: 'https://vt.tiktok.com/ZS9AUSwdVFQuX-y1a0B/',
    image: 'https://i.imgur.com/fI50eIE.jpeg',
  },
  {
    id: 35,
    name: 'CALÇA FLARE ALFAIATARIA SOCIAL CINTURA ALTA',
    link: 'https://vt.tiktok.com/ZS9AUANtheAFg-ORUE4/',
    image: 'https://i.imgur.com/icKWKbv.jpeg',
  },

  // 2. PRODUTOS PADRÃO ANTERIORES
  {
    id: 1,
    name: 'KIT CALÇA BICOLOR FEMININA FORRADA COM LISTAS',
    link: 'https://vt.tiktok.com/ZS9SQ6bJTfKjN-aZz8R/',
    image: 'https://i.imgur.com/VQLdkyT.jpeg',
  },
  {
    id: 2,
    name: 'CROPPED FITNESS MANGA CURTA SUPLEX ZÍPER',
    link: 'https://vt.tiktok.com/ZS9SQ6waHUdWW-vL3Ma/',
    image: 'https://i.imgur.com/yC7xIQq.jpeg',
  },
  {
    id: 3,
    name: 'CORSELET SUPLEX COM TOQUE DE POLIAMIDA',
    link: 'https://vt.tiktok.com/ZS9SQMNkK8SkU-Hk4M5/',
    image: 'https://i.imgur.com/CEQRiPT.jpeg',
  },
  {
    id: 4,
    name: 'VESTIDO MIDI TOMARA QUE CAIA FEMININO CANELADO',
    link: 'https://vt.tiktok.com/ZS9SQMAJ3Q5F8-cEYjc/',
    image: 'https://i.imgur.com/hMA8ouq.jpeg',
  },
  {
    id: 5,
    name: 'VESTIDO FEMININO TUBINHO BÁSICO SUPLEX PREMIUM',
    link: 'https://vt.tiktok.com/ZS9SQMm6x2a36-NdyVc/',
    image: 'https://i.imgur.com/rSfPva6.jpeg',
  },
  {
    id: 6,
    name: 'CALÇA ALFAIATARIA FEMININA BÁSICA',
    link: 'https://vt.tiktok.com/ZS9SQMqXy2Wu5-qO2uU/',
    image: 'https://i.imgur.com/Z57M2dq.jpeg',
  },
  {
    id: 7,
    name: 'SHORT SAIA FEMININO COM DETALHE DOURADO NA FIVELA',
    link: 'https://vt.tiktok.com/ZS9SQMwAdxXN2-zEwvL/',
    image: 'https://i.imgur.com/XoTyLMa.jpeg',
  },
  {
    id: 8,
    name: 'KIT 3 SHORT FITNESS FEMININO CANELADO',
    link: 'https://vt.tiktok.com/ZS9SQrRGEt619-hyUKM/',
    image: 'https://i.imgur.com/uVUNQrI.jpeg',
  },
  {
    id: 9,
    name: 'SAÍDA DE PRAIA CURTA COM FRANJA EM TRICOT',
    link: 'https://vt.tiktok.com/ZS9SQrksvaL4j-jR4OL/',
    image: 'https://i.imgur.com/RuLaJF1.jpeg',
  },
  {
    id: 10,
    name: 'CONJUNTO 1 BODY GOLA QUADRADA BRANCO + SHORT ALFAIATARIA COM CINTO',
    link: 'https://vt.tiktok.com/ZS9SQr5ThfAxN-Y98sf/',
    image: 'https://i.imgur.com/YsoaeHO.jpeg',
  },

  // 3. PRODUTOS PLUS SIZE (No Final da Lista)
  {
    id: 11,
    name: 'VESTIDO FEMININO ELEGANTE COM ESTAMPA, UM OMBRO SÓ, RECORTES E AMARRAÇÃO',
    link: 'https://vt.tiktok.com/ZS9SQheSE1GXe-5SBL8/',
    image: 'https://i.imgur.com/kY7NUrT.jpeg',
    isPlusSize: true,
  },
  {
    id: 12,
    name: 'VESTIDO PLUS SIZE PRETO ENVELOPE AMARRAÇÃO MANGA LONGA DECOTE V',
    link: 'https://vt.tiktok.com/ZS9SQhU2D3mTu-KD5JG/',
    image: 'https://i.imgur.com/FVPD0PI.jpeg',
    isPlusSize: true,
  },
  {
    id: 13,
    name: 'CALÇA FEMININA PLUS SIZE PANTALONA WIDE CINTURA ALTA COM LISTRAS BRANCAS',
    link: 'https://vt.tiktok.com/ZS9SQhqjJofwo-Bnqmc/',
    image: 'https://i.imgur.com/LnZXr2H.jpeg',
    isPlusSize: true,
  },
  {
    id: 14,
    name: 'VESTIDO FEMININO MIDI PLUS SIZE ESTAMPADO FLORAL',
    link: 'https://vt.tiktok.com/ZS9SQh3bMwqbA-lCrCE/',
    image: 'https://i.imgur.com/8mP4FVi.jpeg',
    isPlusSize: true,
  },
  {
    id: 15,
    name: 'MACAQUINHO PLUS SIZE SHORTS SAIA ELEGANTE CURTO',
    link: 'https://vt.tiktok.com/ZS9SQkMYJTCNx-hfLHT/',
    image: 'https://i.imgur.com/8dJGAKD.jpeg',
    isPlusSize: true,
  },
  {
    id: 16,
    name: 'SHORTINHO SAIA COURO COURINO FEMININO CURTO',
    link: 'https://vt.tiktok.com/ZS9SQkHPC87Sx-yyyQ6/',
    image: 'https://i.imgur.com/UU3inyg.jpeg',
    isPlusSize: true,
  },
  {
    id: 17,
    name: 'VESTIDO ALÇA LONGO FENDA LATERAL CANELADO',
    link: 'https://vt.tiktok.com/ZS9SQkWm5kbEp-rcjFa/',
    image: 'https://i.imgur.com/jK20L85.jpeg',
    isPlusSize: true,
  },
  {
    id: 18,
    name: 'CONJUNTO SHORT SAIA E TOP DO SLIM AO PLUS SIZE',
    link: 'https://vt.tiktok.com/ZS9SQBdY9m54L-RUpdu/',
    image: 'https://i.imgur.com/kNHD8as.jpeg',
    isPlusSize: true,
  },
  {
    id: 19,
    name: 'CONJUNTO FEMININO PLUS SIZE SAIA',
    link: 'https://vt.tiktok.com/ZS9SQBMKaFKqA-qmRdY/',
    image: 'https://i.imgur.com/SMs59jw.jpeg',
    isPlusSize: true,
  },
  {
    id: 20,
    name: 'BLUSA CROPPED BATA BABADO PLUS SIZE',
    link: 'https://vt.tiktok.com/ZS9SQByCRpdTf-VAf8D/',
    image: 'https://i.imgur.com/105FPvT.jpeg',
    isPlusSize: true,
  },
];

export function Produtos() {
  const [globalState, setGlobalState] = useState(() => getCachedGlobalState());
  const [isAdmin, setIsAdmin] = useState(() => isCurrentUserAdmin());
  const [selectedFilter, setSelectedFilter] = useState('all');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);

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

  const allProdutos = useMemo(() => {
    const hiddenSet = new Set((globalState.hiddenProductIds || []).map(String));
    const admList = (globalState.admProducts || [])
      .filter((p) => !hiddenSet.has(String(p.id)))
      .map((p) => ({ ...p, isNew: true, isCustom: true }));

    const admIds = new Set(admList.map((p) => String(p.id)));
    const baseList = defaultProdutosData.filter(
      (p) => !hiddenSet.has(String(p.id)) && !admIds.has(String(p.id))
    );

    return [...admList, ...baseList];
  }, [globalState]);

  const productFilters = useMemo(() => {
    const seen = new Set<string>();
    const list: { id: string; label: string }[] = [
      { id: 'all', label: 'Todos' },
      { id: '__plus_size__', label: 'Plus Size' }
    ];
    seen.add('all');
    seen.add('plus size');

    for (const f of globalState.customProductFilters || []) {
      const key = f.label.trim().toLowerCase();
      if (key && !seen.has(key)) {
        seen.add(key);
        list.push({ id: f.label.trim(), label: f.label.trim() });
      }
    }

    for (const p of allProdutos) {
      const cat = (p.category || '').trim();
      const key = cat.toLowerCase();
      if (cat && !seen.has(key)) {
        seen.add(key);
        list.push({ id: cat, label: cat });
      }
    }

    return list;
  }, [allProdutos, globalState.customProductFilters]);

  const produtos = useMemo(() => {
    if (selectedFilter === 'all') return allProdutos;
    if (selectedFilter === '__plus_size__') {
      return allProdutos.filter((p) => p.isPlusSize || (p.category || '').toLowerCase().includes('plus'));
    }
    const target = selectedFilter.trim().toLowerCase();
    return allProdutos.filter((p) => (p.category || '').trim().toLowerCase() === target);
  }, [allProdutos, selectedFilter]);

  const handleDeleteProduct = async (id: string | number) => {
    if (!isAdmin) return;
    setDeletingId(String(id));
    try {
      const next = await deleteGlobalProduct(id);
      setGlobalState(next);
    } catch (err: any) {
      alert(err?.message || 'Erro ao excluir produto.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleRestoreDefaults = async () => {
    if (!isAdmin) return;
    setRestoring(true);
    try {
      const next = await restoreGlobalDefaultProducts();
      setGlobalState(next);
    } catch (err: any) {
      alert(err?.message || 'Erro ao restaurar produtos padrão.');
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div className="w-full max-w-7xl mx-auto pb-12">
      
      {/* Header */}
      <div className="mb-8 relative">
        <div className="absolute -top-10 -left-10 w-48 h-48 bg-[#00e5ff]/20 rounded-full blur-[80px] pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-3 px-4 py-2 rounded-full bg-white/5 border border-white/10 backdrop-blur-md mb-6 shadow-xl">
              <Package className="w-5 h-5 text-[#00e5ff]" />
              <span className="text-[10px] md:text-xs font-bold tracking-widest text-white/80 uppercase">Arsenal de Vendas</span>
            </div>
            
            <h1 className="text-4xl md:text-5xl lg:text-6xl font-black text-white tracking-tighter mb-4 drop-shadow-2xl leading-[1.05]">
              Produtos <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#00e5ff] to-[#ff007f]">Vencedores</span>
            </h1>
            
            <p className="text-white/60 text-base max-w-xl font-medium leading-relaxed drop-shadow-lg">
              Acesse os produtos validados que estão gerando mais lucro no mercado. Modele as ofertas ou adicione-os diretamente na sua esteira de vendas.
            </p>
          </div>

          {isAdmin && globalState.hiddenProductIds.length > 0 && (
            <button
              onClick={handleRestoreDefaults}
              disabled={restoring}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-bold transition-all cursor-pointer shrink-0"
            >
              <RotateCcw className={`w-4 h-4 ${restoring ? 'animate-spin' : ''}`} />
              Restaurar padrão excluído(s) ({globalState.hiddenProductIds.length})
            </button>
          )}
        </div>
      </div>

      {/* Filtros de Produtos (Incluindo Filtros Criados pelo ADM) */}
      <div className="mb-8 flex items-center gap-2 overflow-x-auto pb-2 scrollbar-hide">
        {productFilters.map((f) => {
          const active = selectedFilter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setSelectedFilter(f.id)}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-colors cursor-pointer border ${
                active
                  ? 'bg-[#00e5ff] text-black border-[#00e5ff]'
                  : 'bg-white/5 text-white/70 border-white/10 hover:bg-white/10 hover:text-white'
              }`}
            >
              {f.id !== 'all' && <Tag className="w-3 h-3 opacity-70" />}
              {f.label}
            </button>
          );
        })}
      </div>

      {/* Grid de Produtos - Layout Exclusivo de Imagem + Botão Inferior */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-10 pt-4">
        {produtos.map((produto) => {
          const isDeleting = deletingId === String(produto.id);
          return (
            <div key={produto.id} className="flex flex-col group">
              
              {/* Card EXCLUSIVO para a Imagem (Formato Vertical Super Arredondado) */}
              <div className="relative w-full aspect-[3/4] rounded-2xl md:rounded-[32px] overflow-hidden border border-white/10 shadow-2xl hover:shadow-[0_20px_50px_-10px_rgba(0,229,255,0.25)] transition-all duration-500 hover:-translate-y-2 mb-5">
                
                <img 
                  src={produto.image} 
                  alt={produto.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700" 
                />

                {/* Top Left Badges: Selo NOVO / Categoria */}
                <div className="absolute top-4 left-4 z-20 flex flex-col items-start gap-1.5">
                  {(produto.isNew || produto.isCustom) && (
                    <div className="inline-flex items-center gap-1 bg-gradient-to-r from-[#00e5ff] to-[#00b8d4] text-black text-[9px] font-black uppercase tracking-widest px-3 py-1.5 rounded-full shadow-[0_0_15px_rgba(0,229,255,0.6)]">
                      <Sparkles className="w-2.5 h-2.5" />
                      Novo
                    </div>
                  )}
                  {produto.category && (
                    <div className="bg-black/65 backdrop-blur-md border border-white/15 text-white text-[9px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full">
                      {produto.category}
                    </div>
                  )}
                </div>

                {/* Top Right: Etiqueta PLUS SIZE e/ou Botão Excluir do ADM */}
                <div className="absolute top-4 right-4 z-20 flex items-center gap-1.5">
                  {produto.isPlusSize && (
                    <div className="bg-gradient-to-r from-[#ff007f] to-[#ff4d4d] text-white text-[9px] font-black uppercase tracking-widest px-3 py-1.5 rounded-full shadow-[0_0_15px_rgba(255,0,127,0.5)]">
                      PLUS
                    </div>
                  )}
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => handleDeleteProduct(produto.id)}
                      disabled={isDeleting}
                      title="Excluir produto para todos os usuários"
                      className="px-2.5 py-1.5 rounded-xl bg-red-600/90 hover:bg-red-600 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1 shadow-lg transition-all cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3 h-3" />
                      {isDeleting ? '...' : 'Excluir'}
                    </button>
                  )}
                </div>
                
                {/* Degradê escuro embaixo apenas para ler o nome */}
                <div className="absolute inset-0 bg-gradient-to-t from-[#030303] via-[#030303]/30 to-transparent opacity-90" />
                
                {/* Overlay de Hover (Glow Ciano) */}
                <div className="absolute inset-0 bg-[#00e5ff]/0 group-hover:bg-[#00e5ff]/10 mix-blend-overlay transition-colors duration-500" />
                
                {/* Nome, Valor e Comissão sobrepostos na Imagem */}
                <div className="absolute inset-x-0 bottom-0 p-5 md:p-6 flex flex-col items-center justify-end text-center z-10">
                  {(produto.price || produto.commission) && (
                    <div className="flex flex-wrap items-center justify-center gap-1.5 mb-2">
                      {produto.price && (
                        <span className="px-2.5 py-0.5 rounded-md bg-[#00ff66]/20 border border-[#00ff66]/40 text-[#00ff66] text-[10px] font-black">
                          {produto.price}
                        </span>
                      )}
                      {produto.commission && (
                        <span className="px-2 py-0.5 rounded-md bg-[#00e5ff]/20 border border-[#00e5ff]/40 text-[#00e5ff] text-[10px] font-bold">
                          Comissão {produto.commission.includes('%') ? produto.commission : `${produto.commission}%`}
                        </span>
                      )}
                    </div>
                  )}
                  <h3 className="font-bold text-xs md:text-sm tracking-wide text-white/90 group-hover:text-white transition-colors duration-300 drop-shadow-md leading-snug">
                    {produto.name}
                  </h3>
                </div>

              </div>
              
              {/* Botão de Ação de Vidro (Glassmorphism Premium) */}
              <a 
                href={produto.link}
                target="_blank"
                rel="noreferrer"
                className="w-full py-3 md:py-4 rounded-xl md:rounded-2xl font-black text-[10px] md:text-xs uppercase tracking-[0.2em] text-white/90 hover:text-white bg-white/5 backdrop-blur-md border border-white/10 hover:border-white/30 hover:bg-white/10 transition-all duration-300 flex items-center justify-center gap-3 shadow-[0_4px_30px_rgba(0,0,0,0.1)] hover:shadow-[0_0_20px_rgba(255,255,255,0.15)] relative overflow-hidden group/btn"
              >
                {/* Efeito de iluminação interna (brilho de vidro no topo) */}
                <div className="absolute inset-0 rounded-2xl shadow-[inset_0_1px_1px_rgba(255,255,255,0.2)] pointer-events-none" />
                <ExternalLink className="w-4 h-4 text-white/70 group-hover/btn:text-white transition-colors" />
                <span className="relative z-10">Acessar Produto</span>
              </a>
              
            </div>
          );
        })}
      </div>

    </div>
  );
}
