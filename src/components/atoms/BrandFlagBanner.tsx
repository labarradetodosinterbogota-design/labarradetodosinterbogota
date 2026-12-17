import React from 'react';
import {
  BAR_FLAG_BANNER_ASSET_PATH,
  BAR_FLAG_BANNER_FALLBACK_ASSET_PATH,
  BAR_OFFICIAL_NAME,
} from '../../constants/brand';

type BrandFlagBannerProps = {
  className?: string;
};

export const BrandFlagBanner: React.FC<BrandFlagBannerProps> = ({ className = '' }) => {
  return (
    <figure className={`brand-flag-banner ${className}`.trim()}>
      <picture>
        <source srcSet={BAR_FLAG_BANNER_ASSET_PATH} type="image/webp" />
        <img
          src={BAR_FLAG_BANNER_FALLBACK_ASSET_PATH}
          alt={`Bandera ${BAR_OFFICIAL_NAME}`}
          decoding="async"
          fetchPriority="high"
          className="brand-flag-banner__image"
        />
      </picture>
      <div className="brand-flag-banner__veil" aria-hidden="true" />
    </figure>
  );
};
