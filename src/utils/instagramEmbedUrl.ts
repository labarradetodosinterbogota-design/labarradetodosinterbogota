/**
 * Normaliza un enlace público de Instagram (post, reel o TV) al permalink canónico.
 * Acepta rutas con o sin nombre de usuario.
 */
export function buildInstagramPermalink(permalink: string): string | null {
  const trimmed = permalink.trim();
  if (!trimmed) return null;
  try {
    const u = new URL(trimmed);
    const host = u.hostname.toLowerCase();
    if (host !== 'instagram.com' && host !== 'www.instagram.com') {
      return null;
    }
    const path = u.pathname.replace(/\/$/, '');
    const match = path.match(/\/(p|reel|tv)\/([^/]+)\/?$/);
    if (!match) {
      return null;
    }
    const kind = match[1];
    const shortcode = match[2];
    return `https://www.instagram.com/${kind}/${shortcode}/`;
  } catch {
    return null;
  }
}

/**
 * Convierte un enlace público de post, reel o TV de Instagram en la URL de embed oficial.
 */
export function buildInstagramEmbedSrc(permalink: string): string | null {
  const canonical = buildInstagramPermalink(permalink);
  if (!canonical) return null;
  return `${canonical}embed`;
}
