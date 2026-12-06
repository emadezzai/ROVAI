import React from 'react';

export interface SliderProps {
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step?: number;
  disabled?: boolean;
  id?: string;
  ariaLabel?: string;
  unit?: string;
}

export const Slider: React.FC<SliderProps> = ({
  value,
  onChange,
  min,
  max,
  step = 1,
  disabled = false,
  id,
  ariaLabel,
  unit = '',
}) => {
  return (
    <div className="options-slider-group">
      <input
        id={id}
        type="range"
        className="options-slider"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        disabled={disabled}
        aria-label={ariaLabel}
      />
      <span className="slider-value-display">
        {value}
        {unit}
      </span>
    </div>
  );
};
