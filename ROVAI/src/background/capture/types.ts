export interface CaptureOptions {
  format?: 'png' | 'jpeg';
  quality?: number;
  /** Busts the 5s screenshot cache — needed when capturing successive video frames. */
  nonce?: string | number;
}

export interface RegionRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PageMetadata {
  title?: string;
  url?: string;
  description?: string;
  ogImage?: string;
  lang?: string;
  charset?: string;
  viewport?: string;
  themeColor?: string;
  favicon?: string;
  canonical?: string;
}

export interface AccessibilityNode {
  role?: string;
  name?: string;
  value?: string;
  description?: string;
  nodeId: string;
  parentId?: string;
  childIds?: string[];
}
