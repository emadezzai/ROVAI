type IconProps = { size?: number };
const base = (size: number) => ({
  width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
  strokeWidth: 1.75, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true,
});

export const CheckIcon = ({ size = 18 }: IconProps) => (<svg {...base(size)}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>);
export const TabsIcon = ({ size = 20 }: IconProps) => (<svg {...base(size)}><rect x="3" y="5" width="18" height="14" rx="2.5" /><path d="M3 9h18M8 5v4" /></svg>);
export const LockIcon = ({ size = 20 }: IconProps) => (<svg {...base(size)}><rect x="4.5" y="10.5" width="15" height="10" rx="2.5" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /></svg>);
export const CursorIcon = ({ size = 20 }: IconProps) => (<svg {...base(size)}><path d="M5 4l5.5 15 2.3-6.2L19 10.5 5 4z" /></svg>);
export const MicIcon = ({ size = 22 }: IconProps) => (<svg {...base(size)}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" /></svg>);
export const PanelIcon = ({ size = 20 }: IconProps) => (<svg {...base(size)}><rect x="3" y="4.5" width="18" height="15" rx="2.5" /><path d="M14.5 4.5v15" /></svg>);
export const KeyIcon = ({ size = 20 }: IconProps) => (<svg {...base(size)}><circle cx="8" cy="15" r="3.5" /><path d="M10.5 12.5L19 4M16 7l2.5 2.5M13.5 9.5L15.5 11.5" /></svg>);
export const ArrowIcon = ({ size = 16 }: IconProps) => (<svg {...base(size)}><path d="M5 12h14M13 6l6 6-6 6" /></svg>);
export const BackIcon = ({ size = 16 }: IconProps) => (<svg {...base(size)}><path d="M19 12H5M11 6l-6 6 6 6" /></svg>);
