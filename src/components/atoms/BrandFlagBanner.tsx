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
      <svg className="brand-flag-banner__wave" viewBox="0 0 1440 48" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0,22 C120,40 240,6 380,20 C520,34 640,8 780,22 C920,36 1060,10 1200,24 C1300,32 1380,38 1440,28 L1440,48 L0,48 Z" />
      </svg>
    </figure>
  );
};
