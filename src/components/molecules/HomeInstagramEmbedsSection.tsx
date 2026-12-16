import React, { useMemo } from 'react';
import { Clapperboard } from 'lucide-react';
import { Spinner } from '../atoms';
import { LazyInstagramEmbed } from './LazyInstagramEmbed';
import { BarOfficialSocialLinks } from './BarOfficialSocialLinks';
import { useHomepageInstagramEmbeds, useHomepageInstagramProfile } from '../../hooks/useHomepageInstagramEmbeds';
import {
  BAR_OFFICIAL_INSTAGRAM_FEATURED_REEL_URL,
  BAR_OFFICIAL_INSTAGRAM_URL,
} from '../../constants/brand';
import { buildInstagramPermalink } from '../../utils/instagramEmbedUrl';

type ResolvedPublicEmbed = {
  id: string;
  title: string | null;
  permalink: string;
};

function mapRowsToEmbeds(
  rows: ReadonlyArray<{ id: string; title: string | null; permalink: string }>
): ResolvedPublicEmbed[] {
  return rows.flatMap((row) => {
    const permalink = buildInstagramPermalink(row.permalink);
    if (!permalink) return [];
    return [{ id: row.id, title: row.title, permalink }];
  });
}

function resolveProfileUrl(stored: string | null | undefined): string {
  const trimmed = stored?.trim() ?? '';
  return trimmed.length > 0 ? trimmed : BAR_OFFICIAL_INSTAGRAM_URL;
}

function featuredOfficialEmbed(): ResolvedPublicEmbed | null {
  const permalink = buildInstagramPermalink(BAR_OFFICIAL_INSTAGRAM_FEATURED_REEL_URL);
  if (!permalink) return null;
  return {
    id: 'official-featured-reel',
    title: 'Video fijado · Instagram oficial',
    permalink,
  };
}

function shortcodeFromPermalink(permalink: string): string | null {
  const match = permalink.match(/\/(p|reel|tv)\/([^/]+)\/?$/);
  return match?.[2] ?? null;
}

function mergeWithFeatured(fromDb: ResolvedPublicEmbed[]): ResolvedPublicEmbed[] {
  const featured = featuredOfficialEmbed();
  if (!featured) return fromDb;

  if (fromDb.length === 0) {
    return [featured];
  }

  const featuredCode = shortcodeFromPermalink(featured.permalink);
  const alreadyPresent = fromDb.some(
    (item) => shortcodeFromPermalink(item.permalink) === featuredCode
  );
  if (alreadyPresent) {
    return fromDb;
  }

  return [featured, ...fromDb];
}

export const HomeInstagramEmbedsSection: React.FC = () => {
  const embedsQuery = useHomepageInstagramEmbeds();
  const profileQuery = useHomepageInstagramProfile();

  const items = useMemo(
    () => mergeWithFeatured(mapRowsToEmbeds(embedsQuery.data ?? [])),
    [embedsQuery.data]
  );
  const profileUrl = resolveProfileUrl(profileQuery.data);

  if (embedsQuery.isLoading || profileQuery.isLoading) {
    return (
      <section className="flex justify-center rounded-2xl border border-dark-200 bg-white px-6 py-12 shadow-sm">
        <Spinner size="lg" />
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-dark-200 bg-white px-6 py-10 shadow-sm">
      <div className="mx-auto max-w-5xl text-center mb-8">
        <div className="inline-flex items-center justify-center gap-2 text-primary-400 mb-2">
          <Clapperboard className="h-8 w-8" aria-hidden />
        </div>
        <h2 className="text-3xl font-bold text-dark-900">Instagram oficial</h2>
        <p className="mt-2 text-lg text-dark-600 max-w-2xl mx-auto">
          Momentos recientes de la barra: mira el video fijado del perfil oficial aquí sin salir de la página.
        </p>
        <div className="mt-4 flex flex-col sm:flex-row items-center justify-center gap-3">
          <a
            href={profileUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center rounded-lg border border-primary-400 px-4 py-2 text-base font-medium text-primary-500 transition-colors hover:bg-primary-50"
          >
            Ver perfil en Instagram
          </a>
          <BarOfficialSocialLinks variant="onLight" className="justify-center" />
        </div>
      </div>

      {embedsQuery.isError && items.length === 0 && (
        <p className="mx-auto max-w-xl text-center text-sm text-dark-500 mb-6">
          No se pudieron cargar los videos embebidos. Usa el enlace de Instagram de arriba.
        </p>
      )}

      {items.length > 0 && (
        <div
          className={`mx-auto grid max-w-6xl gap-8 ${
            items.length > 1 ? 'md:grid-cols-2' : 'grid-cols-1'
          }`}
        >
          {items.map((item) => (
            <div
              key={item.id}
              className="mx-auto w-full max-w-[540px] overflow-hidden rounded-xl border border-dark-200 bg-dark-50 shadow-md"
            >
              {item.title ? (
                <p className="px-4 py-3 text-center text-sm font-semibold text-dark-900 border-b border-dark-100">
                  {item.title}
                </p>
              ) : null}
              <div className="bg-white">
                <LazyInstagramEmbed
                  permalink={item.permalink}
                  title={item.title ?? 'Publicación de Instagram de la barra'}
                  priority={item.id === 'official-featured-reel' || items.length === 1}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
