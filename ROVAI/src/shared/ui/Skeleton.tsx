import React from 'react';

export interface SkeletonProps {
  width?: string | number;
  height?: string | number;
  borderRadius?: string | number;
  className?: string;
}

export const Skeleton: React.FC<SkeletonProps> = ({
  width = '100%',
  height = '16px',
  borderRadius = '4px',
  className = '',
}) => {
  return (
    <div
      className={`cc-skeleton ${className}`}
      data-testid="skeleton-loader"
      style={{
        width,
        height,
        borderRadius,
        background: 'linear-gradient(90deg, var(--bg-hover, rgba(0,0,0,0.06)) 25%, var(--border-color, rgba(0,0,0,0.12)) 50%, var(--bg-hover, rgba(0,0,0,0.06)) 75%)',
        backgroundSize: '200% 100%',
        animation: 'cc-shimmer 1.5s infinite',
      }}
    >
      <style>{`
        @keyframes cc-shimmer {
          0% { background-position: 200% 0; }
          100% { background-position: -200% 0; }
        }
      `}</style>
    </div>
  );
};

export interface SkeletonMessageProps {
  role?: 'user' | 'assistant';
}

export const SkeletonMessage: React.FC<SkeletonMessageProps> = ({ role = 'assistant' }) => {
  const isUser = role === 'user';
  return (
    <div
      className={`skeleton-message skeleton-message-${role}`}
      data-testid={`skeleton-message-${role}`}
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: isUser ? 'flex-end' : 'flex-start',
        gap: '6px',
        padding: '8px 12px',
        width: '100%',
      }}
    >
      <Skeleton width={isUser ? '40%' : '75%'} height="14px" borderRadius="6px" />
      <Skeleton width={isUser ? '60%' : '90%'} height="14px" borderRadius="6px" />
      {!isUser && <Skeleton width="50%" height="14px" borderRadius="6px" />}
    </div>
  );
};
