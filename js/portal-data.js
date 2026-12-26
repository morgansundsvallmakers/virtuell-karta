const vector = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
export function normalizePortals(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  return value
    .filter((p) => {
      if (
        !p ||
        typeof p.id !== 'string' ||
        seen.has(p.id) ||
        !vector(p.position) ||
        !Number.isFinite(p.yaw)
      )
        return false;
      seen.add(p.id);
      return true;
    })
    .map((p) => ({
      id: p.id,
      name: String(p.name || 'Portal').slice(0, 100),
      position: [...p.position],
      yaw: p.yaw,
      preview: p.preview === true,
      links: Array.isArray(p.links)
        ? p.links
            .filter((l) => l && typeof l.sceneId === 'string' && typeof l.portalId === 'string')
            .map((l) => ({ sceneId: l.sceneId, portalId: l.portalId }))
        : []
    }));
}
