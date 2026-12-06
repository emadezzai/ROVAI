import React, { useEffect } from 'react';

export interface ImageLightboxProps {
  src: string | null;
  alt?: string;
  locale?: 'ar' | 'en' | string;
  onClose: () => void;
}

function openImageInNewTab(src: string): void {
  if (src.startsWith('data:')) {
    try {
      const [meta, b64] = src.split(',');
      const mime = meta.match(/data:([^;]+)/)?.[1] || 'image/png';
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const blobUrl = URL.createObjectURL(new Blob([bytes], { type: mime }));
      window.open(blobUrl, '_blank', 'noopener,noreferrer');
      return;
    } catch {
      /* fall through */
    }
  }
  window.open(src, '_blank', 'noopener,noreferrer');
}

function downloadImage(src: string, alt?: string): void {
  const a = document.createElement('a');
  a.href = src;
  const safeName = (alt || 'rovai-image').replace(/[^a-z0-9_-]+/gi, '-').toLowerCase();
  a.download = `${safeName || 'rovai-image'}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export const ImageLightbox: React.FC<ImageLightboxProps> = ({ src, alt, locale = 'ar', onClose }) => {
  const isAr = locale === 'ar';

  useEffect(() => {
    if (!src) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [src, onClose]);

  if (!src) return null;

  return (
    <div
      className="rovai-lightbox-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={alt || (isAr ? 'معاينة الصورة' : 'Image preview')}
      data-testid="image-lightbox"
      onClick={onClose}
    >
      <div className="rovai-lightbox-toolbar" onClick={(e) => e.stopPropagation()} dir="ltr">
        <button
          type="button"
          className="rovai-lightbox-btn"
          onClick={() => openImageInNewTab(src)}
          title={isAr ? 'فتح في تابة جديدة' : 'Open in new tab'}
          data-testid="lightbox-open-tab"
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
            <polyline points="15 3 21 3 21 9" />
            <line x1="10" y1="14" x2="21" y2="3" />
          </svg>
          <span>{isAr ? 'فتح بالحجم الكامل' : 'Open full size'}</span>
        </button>

        <button
          type="button"
          className="rovai-lightbox-btn"
          onClick={() => downloadImage(src, alt)}
          title={isAr ? 'تحميل الصورة' : 'Download image'}
          data-testid="lightbox-download"
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
          <span>{isAr ? 'تحميل' : 'Download'}</span>
        </button>

        <button
          type="button"
          className="rovai-lightbox-btn rovai-lightbox-close"
          onClick={onClose}
          aria-label={isAr ? 'إغلاق' : 'Close'}
          data-testid="lightbox-close"
        >
          ✕
        </button>
      </div>

      <img
        className="rovai-lightbox-img"
        src={src}
        alt={alt || 'Preview'}
        onClick={(e) => e.stopPropagation()}
      />
    </div>
  );
};
