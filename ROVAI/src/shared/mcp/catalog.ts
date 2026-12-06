// Marketplace of remote MCP servers that actually work in ROVAI.
//
// ROVAI's client speaks the Streamable HTTP transport with static header auth
// only — no OAuth login flow. So this list is deliberately limited to servers
// that either need no credentials or accept a pasted API key / token. OAuth-only
// providers (Linear, Notion, Sentry, Atlassian, …) are intentionally left out
// because "Install" could never connect.
//
//   auth: 'none'   → installs and connects out of the box
//   auth: 'header' → paste an API key / personal access token, then install
//
// stdio-only servers (filesystem, git, sqlite, …) are reachable only through a
// local bridge that re-exposes them over Streamable HTTP — see the Filesystem
// entry for the one-liner.
//
// Plain editable list, not a fetched registry — add or correct freely.

export interface CatalogEntry {
  id: string;
  name: string;
  description: string;
  url: string;
  homepage?: string;
  transport?: 'http' | 'sse';
  auth?: 'none' | 'header';
  authHint?: string;
  tags?: string[];
}

export const MCP_CATALOG: CatalogEntry[] = [
  // ─── No credentials ────────────────────────────────────────────────────
  {
    id: 'deepwiki',
    name: 'DeepWiki',
    description: 'Ask questions about any public GitHub repository — indexed docs and code.',
    url: 'https://mcp.deepwiki.com/mcp',
    homepage: 'https://deepwiki.com',
    transport: 'http',
    auth: 'none',
    tags: ['docs', 'github'],
  },
  {
    id: 'microsoft-learn',
    name: 'Microsoft Learn',
    description: 'Search official Microsoft / Azure documentation.',
    url: 'https://learn.microsoft.com/api/mcp',
    homepage: 'https://learn.microsoft.com',
    transport: 'http',
    auth: 'none',
    tags: ['docs', 'azure'],
  },
  {
    id: 'gitmcp',
    name: 'GitMCP (docs)',
    description: 'Documentation for any GitHub project. Append /<owner>/<repo> to the URL for one repo.',
    url: 'https://gitmcp.io/docs',
    homepage: 'https://gitmcp.io',
    transport: 'http',
    auth: 'none',
    tags: ['docs', 'github'],
  },
  {
    id: 'context7',
    name: 'Context7',
    description: 'Up-to-date documentation and code examples for thousands of libraries.',
    url: 'https://mcp.context7.com/mcp',
    homepage: 'https://context7.com',
    transport: 'http',
    auth: 'header',
    authHint: 'Optional — higher rate limits with: Authorization: Bearer <context7 key>',
    tags: ['docs', 'libraries'],
  },
  {
    id: 'huggingface',
    name: 'Hugging Face',
    description: 'Search models, datasets, and Spaces; run selected Space tools.',
    url: 'https://huggingface.co/mcp',
    homepage: 'https://huggingface.co/settings/mcp',
    transport: 'http',
    auth: 'header',
    authHint: 'Optional — for gated content: Authorization: Bearer hf_<token>',
    tags: ['ml'],
  },

  // ─── Paste an API key ─────────────────────────────────────────────────
  {
    id: 'github',
    name: 'GitHub',
    description: 'Official GitHub MCP server — repos, issues, PRs, code search, Actions.',
    url: 'https://api.githubcopilot.com/mcp/',
    homepage: 'https://github.com/github/github-mcp-server',
    transport: 'http',
    auth: 'header',
    authHint: 'Authorization: Bearer <GitHub personal access token>',
    tags: ['dev', 'github'],
  },
  {
    id: 'stripe',
    name: 'Stripe',
    description: 'Query and manage Stripe — customers, payments, invoices, products.',
    url: 'https://mcp.stripe.com',
    homepage: 'https://docs.stripe.com/mcp',
    transport: 'http',
    auth: 'header',
    authHint: 'Authorization: Bearer rk_live_… (a restricted key is recommended)',
    tags: ['payments'],
  },
  {
    id: 'fireflies',
    name: 'Fireflies',
    description: 'Search meeting transcripts and summaries from Fireflies.ai.',
    url: 'https://api.fireflies.ai/mcp',
    homepage: 'https://fireflies.ai',
    transport: 'http',
    auth: 'header',
    authHint: 'Authorization: Bearer <Fireflies API key>',
    tags: ['meetings'],
  },

  // ─── Local (bridge required) ─────────────────────────────────────────
  {
    id: 'filesystem-local',
    name: 'Filesystem (local bridge)',
    description:
      'Read, write, search and list local files. The official server is stdio-only — expose it over ' +
      'Streamable HTTP first, then click Install. Run (leave the terminal open):  npx -y supergateway ' +
      '--stdio "npx -y @modelcontextprotocol/server-filesystem /ABSOLUTE/PATH" --outputTransport ' +
      'streamableHttp --port 8000 --cors  . "Failed to fetch" here means the bridge is not running ' +
      'or not reachable at 127.0.0.1:8000.',
    url: 'http://127.0.0.1:8000/mcp',
    homepage: 'https://github.com/modelcontextprotocol/servers/tree/main/src/filesystem',
    transport: 'http',
    auth: 'none',
    tags: ['files', 'local'],
  },
];
