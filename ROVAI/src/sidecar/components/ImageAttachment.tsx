import React from 'react';
import type { Attachment } from '../state/types';

export interface ImageAttachmentProps {
  attachment: Attachment;
  onRemove?: () => void;
}

export const ImageAttachment: React.FC<ImageAttachmentProps> = ({
  attachment,
  onRemove,
}) => {
  const src = attachment.url || attachment.data || '';

  return (
    <div
      style={{
        position: 'relative',
        display: 'inline-block',
        borderRadius: 'var(--radius-sm)',
        overflow: 'hidden',
        border: '1px solid var(--border)',
        maxWidth: '120px',
        maxHeight: '80px',
      }}
    >
      <img
        src={src}
        alt={attachment.name || 'Attached image'}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          display: 'block',
        }}
      />
      {onRemove && (
        <button
          onClick={onRemove}
          aria-label="Remove image"
          style={{
            position: 'absolute',
            top: 2,
            right: 2,
            background: 'rgba(0,0,0,0.6)',
            color: '#fff',
            borderRadius: '50%',
            width: 16,
            height: 16,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '10px',
            cursor: 'pointer',
          }}
        >
          ✕
        </button>
      )}
    </div>
  );
};
