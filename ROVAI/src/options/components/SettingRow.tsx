import React from 'react';

export interface SettingRowProps {
  title: string;
  description?: string;
  children: React.ReactNode;
  badge?: React.ReactNode;
}

export const SettingRow: React.FC<SettingRowProps> = ({
  title,
  description,
  children,
  badge,
}) => {
  return (
    <div className="setting-row">
      <div className="setting-info">
        <div className="setting-title-row">
          <span className="setting-title">{title}</span>
          {badge && <span className="setting-badge-wrapper">{badge}</span>}
        </div>
        {description && <p className="setting-description">{description}</p>}
      </div>
      <div className="setting-control">{children}</div>
    </div>
  );
};
