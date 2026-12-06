import React from 'react';
import { useTimeOfDay } from '../hooks/useTimeOfDay';
import { RovaiLogo } from '../../sidecar/components/RovaiLogo';

export const Greeting: React.FC = () => {
  const timeOfDay = useTimeOfDay();

  const greetingText =
    timeOfDay === 'morning'
      ? 'Good morning'
      : timeOfDay === 'afternoon'
        ? 'Good afternoon'
        : 'Good evening';

  return (
    <div className="cc-ntp-header">
      <div className="cc-ntp-greeting-wrap">
        <div className="cc-ntp-greeting-row">
          <RovaiLogo size={48} animated className="cc-ntp-emblem" />
          <h1 className="cc-ntp-greeting" id="ntp-greeting">
            {greetingText}
          </h1>
        </div>
        <p className="cc-ntp-subgreeting">Where would you like to go today?</p>
      </div>
    </div>
  );
};
