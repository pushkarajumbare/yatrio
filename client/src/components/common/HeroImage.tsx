import React, { useState } from 'react';
import { SceneBackground, SceneVariant } from './SceneBackground.js';

interface HeroImageProps {
  src?: string;
  alt: string;
  className?: string;
  overlayGradient?: boolean;
  priority?: boolean;
  fallbackVariant?: SceneVariant;
}

export const HeroImage: React.FC<HeroImageProps> = ({
  src,
  alt,
  className = '',
  overlayGradient = true,
  fallbackVariant = 'landing-hero',
}) => {
  const [hasError, setHasError] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);

  // Fallback to SVG scene if image fails to load or no src provided
  if (!src || hasError) {
    return <SceneBackground variant={fallbackVariant} className={className} />;
  }

  return (
    <div className={`relative overflow-hidden ${className}`}>
      {/* Low-quality blur-up placeholder shimmer */}
      {!isLoaded && (
        <div className="absolute inset-0 bg-surface-2 animate-pulse" />
      )}

      <img
        src={src}
        alt={alt}
        loading="lazy"
        onLoad={() => setIsLoaded(true)}
        onError={() => setHasError(true)}
        className={`w-full h-full object-cover transition-opacity duration-500 ${
          isLoaded ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Dark gradient overlay in both modes for >= 4.5:1 text contrast */}
      {overlayGradient && (
        <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/60 to-transparent pointer-events-none" />
      )}
    </div>
  );
};
