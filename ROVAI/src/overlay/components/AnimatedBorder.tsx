import React from 'react';

export interface AnimatedBorderProps {
  active?: boolean;
}

export function AnimatedBorder({ active = true }: AnimatedBorderProps): React.JSX.Element {
  return (
    <>
      <div id="cc-overlay-border" className={active ? 'active' : ''} />
      <div id="cc-overlay-base" />
    </>
  );
}
