const catalogues = {
  rs: { name: 'Serbia Channels', label: 'Serbia', channels: new Set([
    'Belle Amie', 'DM Sat', 'IDJTV', 'Informer TV', 'KTV (Serbia)', 'Kurir TV',
    'Nova (Serbia)', 'Novosadska TV', 'Pannon TV', 'RTS 1 (Serbia)', 'RTS 2', 'RTS Svet',
    'RTV 1 (Serbia)', 'RTV 2', 'RTV Bap', 'RTV Novi Pazar', 'Sandzak TV',
    'SOS Kanal Plus', 'Super TV Smederevo', 'TV AS (Serbia)', 'TV Duga+', 'TV Hram',
    'TV Jefimija', 'TV Kragujevac', 'TV Panon', 'TV Pi Kanal', 'TV Pirot', 'ZICO TV',
  ]) },
  ba: { name: 'Bosnia Channels', label: 'Bosnia and Herzegovina', channels: new Set([
    'BHRT', 'BHT 1', 'Federalna televizija', 'Kanal 6', 'Maria+Vision Medjugorje',
    'Newsmax Balkans', 'RTRS plus', 'RTRS TV', 'RTV Glas Drine', 'RTV HB', 'RTV Zenica',
    'Super TV (Bosnia and Herzegovina)', 'Televizija 5', 'Televizija M', 'TNT Kids TV', 'TV Slon Extra',
  ]) },
};
const manifest = {
  id: 'community.serbia-bosnia-live-tv', version: '1.0.0', name: 'Serbia & Bosnia Live TV',
  description: 'Live television from Serbia and Bosnia and Herzegovina, using IPTV-org playlists.',
  types: ['tv'], resources: ['catalog', 'meta', 'stream'], idPrefixes: ['sb-live:'],
  catalogs: Object.entries(catalogues).map(([id, { name }]) => ({ type: 'tv', id, name })),
};
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, OPTIONS' };
function json(body, status = 200) {
  return Response.json(body, {status, headers: {...cors, 'Cache-Control': status === 200 ? 'public, max-age=300' : 'no-store'}});
}
function parse(playlist, country) {
  const result = new Map();
  let card;
  for (const raw of playlist.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith('#EXTINF:')) {
      card = undefined;
      const [, fields, display] = line.match(/^#EXTINF:((?:"[^"]*"|[^",])*),(.*)$/) ?? [];
      if (!display) continue;
      const name = display.replace(/\s*\[[^\]]+\]/g, '').replace(/\s*\(\d+[pi]\)\s*$/, '').trim();
      if (!catalogues[country].channels.has(name)) continue;
      const key = fields.match(/\btvg-id="([^"]+)"/)?.[1] ?? name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const poster = fields.match(/\btvg-logo="(https:\/\/[^"]+)"/)?.[1];
      const id = 'sb-live:' + country + ':' + key;
      card = { id, type: 'tv', name, poster, posterShape: 'square', description: 'Live TV • ' + catalogues[country].label };
    } else if (line && !line.startsWith('#') && card) {
      if (/^https:\/\//.test(line)) {
        if (!result.has(card.id)) result.set(card.id, { meta: card, streams: [] });
        const { streams } = result.get(card.id);
        if (!streams.some(stream => stream.url === line)) streams.push({ name: 'Live TV', description: card.name, url: line });
      }
      card = undefined;
    }
  }
  return result;
}
async function load(country) {
  const url = 'https://iptv-org.github.io/iptv/countries/' + country + '.m3u';
  const response = await fetch(url, { signal: AbortSignal.timeout(10000), cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 1800, '300-599': 0 } } });
  if (!response.ok) throw new Error('Playlist unavailable');
  const result = parse(await response.text(), country);
  if (!result.size) throw new Error('Playlist has no usable channels');
  return result;
}
export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'GET') return json({ error: 'Method not allowed' }, 405);
    const url = new URL(request.url);
    if (url.pathname === '/') return Response.redirect(new URL('/manifest.json', url), 302);
    if (url.pathname === '/manifest.json') return json(manifest);
    const route = url.pathname.match(/^\/(catalog|meta|stream)\/tv\/([^/]+)\.json$/);
    if (!route) return json({ error: 'Route not found' }, 404);
    const [, resource, encoded] = route;
    try {
      const id = decodeURIComponent(encoded);
      const country = resource === 'catalog' ? id : id.match(/^sb-live:(rs|ba):.+$/)?.[1];
      if (country !== 'rs' && country !== 'ba') return json({ error: 'Catalogue or channel not found' }, 404);
      const channels = await load(country);
      if (resource === 'catalog') return json({ metas: [...channels.values()].map(channel => channel.meta) });
      const channel = channels.get(id);
      if (!channel) return json(resource === 'stream' ? { streams: [] } : { error: 'Channel not found' }, resource === 'stream' ? 200 : 404);
      return json(resource === 'meta' ? { meta: channel.meta } : { streams: channel.streams });
    } catch {
      return json({ error: 'Channel playlist unavailable' }, 503);
    }
  },
};
