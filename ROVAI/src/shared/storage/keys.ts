export const STORAGE_KEYS = {
  // local
  conversations: 'conversations',
  memories: 'memories',
  traces: 'traces',
  schemaVersion: 'schemaVersion',
  // sync
  settings: 'settings',
  theme: 'theme',
  // session
  currentConversation: 'currentConversation',
  currentSelection: 'currentSelection',
  // managed (enterprise)
  blockedDomains: 'BlockedDomains',
  organizationUUID: 'OrganizationUUID',
} as const;
