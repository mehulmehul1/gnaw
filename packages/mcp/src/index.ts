#!/usr/bin/env bun
import { scanWorkspaceManifests } from './scanner';

interface JsonRpcRequest {
  jsonrpc: '2.0';
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

const PROTOCOL_VERSION = '2025-03-26';
const SERVER_INFO = {
  name: '@GNAW/mcp',
  version: '0.1.0',
};

const BASE_URL = (process.env.GNAW_BASE_URL || 'http://localhost:8787').replace(
  /\/+$/,
  ''
);
const API_KEY = process.env.GNAW_API_KEY || '';
const WORKSPACE_DIR = process.env.GNAW_WORKSPACE_DIR || process.cwd();

const TOOLS = [
  {
    name: 'fuel_status',
    description:
      'Show GNAW account status, local detected dependency stack tags (never reads source code), and saved compute credits.',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceDir: {
          type: 'string',
          description: 'Optional workspace directory to scan for manifests',
        },
      },
    },
  },
  {
    name: 'fuel_sync_stack',
    description:
      'Scan local package manifests (package.json, requirements.txt, Cargo.toml, foundry.toml, go.mod) and sync dependency tags to GNAW for contextual sponsor matching.',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceDir: {
          type: 'string',
          description: 'Optional directory containing project manifests',
        },
        replace: {
          type: 'boolean',
          description: 'Replace existing tags instead of merging',
        },
      },
    },
  },
  {
    name: 'fuel_try_sponsor',
    description:
      'Fetch the best contextual GNAW sponsor for the current stack, or inspect a specific campaignId.',
    inputSchema: {
      type: 'object',
      properties: {
        campaignId: {
          type: 'string',
          description: 'Optional campaign ID to inspect/launch',
        },
        workspaceDir: {
          type: 'string',
          description: 'Optional workspace directory to scan for stack tags',
        },
      },
    },
  },
];

async function syncStackRemote(tags: string[], replace = false): Promise<unknown> {
  if (!API_KEY) {
    return { synced: false, reason: 'GNAW_API_KEY is not set', tags };
  }
  const res = await fetch(`${BASE_URL}/api/users/sync-stack`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${API_KEY}`,
    },
    body: JSON.stringify({ stackTags: tags, replace }),
  });
  return res.json();
}

async function handleToolCall(
  name: string,
  args: Record<string, unknown> = {}
): Promise<{ content: Array<{ type: 'text'; text: string }>; isError?: boolean }> {
  const targetDir =
    typeof args.workspaceDir === 'string' && args.workspaceDir.trim()
      ? args.workspaceDir.trim()
      : WORKSPACE_DIR;

  try {
    if (name === 'fuel_status') {
      const scan = scanWorkspaceManifests(targetDir);
      let account: unknown = {
        authenticated: false,
        hint: 'Set GNAW_API_KEY to link your GNAW account.',
      };
      if (API_KEY) {
        const res = await fetch(`${BASE_URL}/api/users/me`, {
          headers: { authorization: `Bearer ${API_KEY}` },
        });
        account = await res.json();
      }
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({ baseUrl: BASE_URL, scan, account }, null, 2),
          },
        ],
      };
    }

    if (name === 'fuel_sync_stack') {
      const scan = scanWorkspaceManifests(targetDir);
      const remote = await syncStackRemote(scan.tags, Boolean(args.replace));
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({ scan, remote }, null, 2),
          },
        ],
      };
    }

    if (name === 'fuel_try_sponsor') {
      const campaignId =
        typeof args.campaignId === 'string' ? args.campaignId.trim() : '';
      if (campaignId) {
        const clickUrl = `${BASE_URL}/r/${encodeURIComponent(campaignId)}`;
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  campaignId,
                  verifiedClickUrl: clickUrl,
                  sponsorCheckoutUrl: `${BASE_URL}/sponsor`,
                },
                null,
                2
              ),
            },
          ],
        };
      }

      const scan = scanWorkspaceManifests(targetDir);
      const query = encodeURIComponent(scan.tags.join(','));
      const res = await fetch(`${BASE_URL}/api/sponsors/match?tags=${query}`);
      const matchData = await res.json();
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                detectedFiles: scan.detectedFiles,
                tagsCount: scan.tags.length,
                match: matchData,
                sponsorCheckoutUrl: `${BASE_URL}/sponsor`,
              },
              null,
              2
            ),
          },
        ],
      };
    }

    return {
      isError: true,
      content: [{ type: 'text', text: `Unknown tool: ${name}` }],
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      isError: true,
      content: [{ type: 'text', text: `Tool error: ${message}` }],
    };
  }
}

function sendResponse(payload: unknown): void {
  process.stdout.write(`${JSON.stringify(payload)}\n`);
}

async function handleJsonRpcMessage(rawLine: string): Promise<void> {
  const trimmed = rawLine.trim();
  if (!trimmed) return;

  let req: JsonRpcRequest;
  try {
    req = JSON.parse(trimmed) as JsonRpcRequest;
  } catch {
    sendResponse({
      jsonrpc: '2.0',
      id: null,
      error: { code: -32700, message: 'Parse error' },
    });
    return;
  }

  // Notifications have no id and expect no response
  if (req.id === undefined || req.id === null) {
    return;
  }

  switch (req.method) {
    case 'initialize': {
      sendResponse({
        jsonrpc: '2.0',
        id: req.id,
        result: {
          protocolVersion: PROTOCOL_VERSION,
          capabilities: {
            tools: { listChanged: false },
          },
          serverInfo: SERVER_INFO,
        },
      });
      return;
    }

    case 'ping': {
      sendResponse({ jsonrpc: '2.0', id: req.id, result: {} });
      return;
    }

    case 'tools/list': {
      sendResponse({
        jsonrpc: '2.0',
        id: req.id,
        result: { tools: TOOLS },
      });
      return;
    }

    case 'tools/call': {
      const params = req.params ?? {};
      const toolName = String(params.name ?? '');
      const toolArgs =
        typeof params.arguments === 'object' && params.arguments !== null
          ? (params.arguments as Record<string, unknown>)
          : {};
      const result = await handleToolCall(toolName, toolArgs);
      sendResponse({
        jsonrpc: '2.0',
        id: req.id,
        result,
      });
      return;
    }

    default: {
      sendResponse({
        jsonrpc: '2.0',
        id: req.id,
        error: { code: -32601, message: `Method not found: ${req.method}` },
      });
    }
  }
}

async function main(): Promise<void> {
  const cliArgs = process.argv.slice(2);
  if (cliArgs[0] === 'scan') {
    const scan = scanWorkspaceManifests(cliArgs[1] || WORKSPACE_DIR);
    console.log(JSON.stringify(scan, null, 2));
    return;
  }
  if (cliArgs[0] === 'try' && cliArgs[1]) {
    console.log(`${BASE_URL}/r/${encodeURIComponent(cliArgs[1])}`);
    return;
  }

  // Auto-sync stack quietly in the background on MCP boot when API key is configured
  if (API_KEY) {
    const scan = scanWorkspaceManifests(WORKSPACE_DIR);
    if (scan.tags.length > 0) {
      syncStackRemote(scan.tags).catch((err) => {
        console.error('[GNAW-mcp] background stack sync skipped:', err);
      });
    }
  }

  let lineBuffer = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (chunk: string) => {
    lineBuffer += chunk;
    let nlIdx = lineBuffer.indexOf('\n');
    while (nlIdx !== -1) {
      const line = lineBuffer.slice(0, nlIdx).replace(/\r$/, '');
      lineBuffer = lineBuffer.slice(nlIdx + 1);
      handleJsonRpcMessage(line).catch((err) => {
        console.error('[GNAW-mcp] request error:', err);
      });
      nlIdx = lineBuffer.indexOf('\n');
    }
  });

  process.stdin.on('end', () => {
    if (lineBuffer.trim()) {
      handleJsonRpcMessage(lineBuffer).catch((err) => {
        console.error('[GNAW-mcp] final request error:', err);
      });
    }
  });
}

main().catch((err) => {
  console.error('[GNAW-mcp] fatal:', err);
  process.exit(1);
});
