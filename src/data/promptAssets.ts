// Mapeia todas as imagens locais da Biblioteca de Prompts (Ambientes, Trocas, Influenciadoras, Plus Size, etc.)
// diretamente dentro de src/assets/prompts para funcionar 100% no localhost e na Vercel (mvzclass.com.br) sem lag.

const rawAssetModules = import.meta.glob('../assets/prompts/*.{jpg,jpeg,png,webp}', {
  eager: true,
  import: 'default'
}) as Record<string, string>;

const assetMapByFilename: Record<string, string> = {};

for (const [fullPath, resolvedUrl] of Object.entries(rawAssetModules)) {
  const filename = fullPath.split('/').pop();
  if (filename) {
    assetMapByFilename[filename.toLowerCase()] = resolvedUrl;
    const withoutExt = filename.replace(/\.(jpe?g|png|webp)$/i, '').toLowerCase();
    assetMapByFilename[`${withoutExt}.jpg`] = resolvedUrl;
    assetMapByFilename[`${withoutExt}.png`] = resolvedUrl;
  }
}

export function resolveLocalPromptAsset(url?: string): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (!trimmed) return '';

  // Extrai o nome do arquivo caso venha como "assets/ambiente-01.jpg", "./assets/...", "/assets/..." ou "https://promptsmvz.site/assets/..."
  const match = trimmed.match(/(?:^|\/)assets\/([a-zA-Z0-9._-]+\.(?:jpe?g|png|webp))$/i);
  if (match && match[1]) {
    const key = match[1].toLowerCase();
    if (assetMapByFilename[key]) {
      return assetMapByFilename[key];
    }
    return `/assets/${match[1].replace(/\.png$/i, '.jpg')}`;
  }

  return trimmed;
}
