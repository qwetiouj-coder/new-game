// Shared map and asset loading. Paths resolve from the project root, including GitHub Pages subpaths.
const ROOT = new URL('../../', import.meta.url);
export function assetUrl(path) {
  if (typeof path !== 'string' || !path) throw new Error('Путь к ассету отсутствует');
  return new URL(path, ROOT).href;
}
export async function loadMap() {
  const response = await fetch(new URL('public/maps/tavern.json', ROOT));
  if (!response.ok) throw new Error('Карта не загружена: HTTP ' + response.status);
  const map = await response.json();
  if (map.format !== 'tavern-map' || map.tileSize !== 32) throw new Error('Неверный формат карты');
  return map;
}
