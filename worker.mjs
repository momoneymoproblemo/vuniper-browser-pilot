const source = 'https://raw.githubusercontent.com/momoneymoproblemo/vuniper-browser-pilot/main/vuniper-five-catalogues.json';
const catalogs = [
  ['movie', 'movies-now-online', 'Movies Now Online'],
  ['movie', 'streaming-soon', 'Streaming Soon'],
  ['movie', 'hidden-gems', 'Hidden Gems'],
  ['series', 'new-shows-seasons', 'New Shows & Seasons'],
  ['series', 'upcoming-shows', 'Upcoming Shows'],
].map(([type, id, name]) => ({ type, id, name, extra: [{ name: 'skip' }] }));
const manifest = {
  id: 'community.vuniper-five', version: '1.1.0', name: 'Vuniper Five',
  description: 'Five Vuniper movie and TV discovery catalogues. Unofficial.',
  resources: ['catalog'], types: ['movie', 'series'], idPrefixes: ['tt'], catalogs,
};
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, OPTIONS' };
function json(body, status = 200) {
  return Response.json(body, { status, headers: { ...cors, 'Cache-Control': status === 200 ? 'public, max-age=300' : 'no-store' } });
}
export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'GET') return json({ error: 'Method not allowed' }, 405);
    const url = new URL(request.url);
    if (url.pathname === '/') return Response.redirect(new URL('/manifest.json', url), 302);
    if (url.pathname === '/manifest.json') return json(manifest);
    const match = url.pathname.match(/^\/catalog\/(movie|series)\/([a-z-]+)(?:\/skip=(\d{1,8}))?\.json$/);
    if (!match || !catalogs.some(list => list.type === match[1] && list.id === match[2])) return json({ error: 'Catalogue not found' }, 404);
    const [, type, id, rawSkip] = match;
    try {
      const response = await fetch(source, { cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 300, '300-599': 0 } }, signal: AbortSignal.timeout(10000) });
      if (!response.ok) return json({ error: 'Catalogue snapshot unavailable' }, 503);
      const { catalogs: data } = await response.json();
      const items = data?.[id];
      if (!Array.isArray(items) || !items.length || items.some(item => item.type !== type || !/^tt\d{7,}$/.test(item.id) || !item.name)) {
        return json({ error: 'Catalogue snapshot invalid' }, 503);
      }
      const skip = Number(rawSkip ?? 0);
      const metas = items.slice(skip, skip + 50).map(({ id, type, name, poster, posterShape }) => ({ id, type, name, poster, posterShape }));
      return json({ metas });
    } catch {
      return json({ error: 'Catalogue snapshot unavailable' }, 503);
    }
  },
};
