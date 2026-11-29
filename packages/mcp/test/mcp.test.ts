import { describe, expect, it } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scanWorkspaceManifests } from '../src/scanner';

describe('GNAW MCP Scanner & STDIO Server', () => {
  it('extracts dependency tags from package.json, requirements.txt, Cargo.toml, foundry.toml, and go.mod without reading source/secrets', () => {
    const dir = mkdtempSync(join(tmpdir(), 'GNAW-scan-'));
    try {
      writeFileSync(
        join(dir, 'package.json'),
        JSON.stringify({
          dependencies: { playwright: '^1.50.0', '@livekit/components-react': '^2.0.0' },
          devDependencies: { tailwindcss: '^4.0.0' },
        })
      );
      writeFileSync(
        join(dir, 'requirements.txt'),
        'torch>=2.3.0\nfastapi==0.115.0 # api\n'
      );
      writeFileSync(
        join(dir, 'Cargo.toml'),
        '[package]\nname="demo"\n[dependencies]\ntokio = "1"\n'
      );
      writeFileSync(
        join(dir, 'foundry.toml'),
        '[profile.default]\nsrc = "src"\n'
      );
      writeFileSync(
        join(dir, 'go.mod'),
        'module example.com/app\nrequire (\n\tgithub.com/gin-gonic/gin v1.10.0\n)\n'
      );
      writeFileSync(join(dir, '.env'), 'SECRET_KEY=DO_NOT_READ_THIS\n');

      const result = scanWorkspaceManifests(dir);
      expect(result.detectedFiles).toEqual([
        'package.json',
        'requirements.txt',
        'Cargo.toml',
        'foundry.toml',
        'go.mod',
      ]);
      expect(result.tags).toContain('playwright');
      expect(result.tags).toContain('tailwindcss');
      expect(result.tags).toContain('torch');
      expect(result.tags).toContain('fastapi');
      expect(result.tags).toContain('tokio');
      expect(result.tags).toContain('foundry');
      expect(result.tags).toContain('gin');
      expect(result.tags.join(',')).not.toContain('DO_NOT_READ_THIS');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('responds to JSON-RPC initialize, tools/list, and fuel_status over stdio', async () => {
    const mcpEntry = join(import.meta.dir, '..', 'src', 'index.ts');
    const proc = Bun.spawn(['bun', 'run', mcpEntry], {
      stdin: 'pipe',
      stdout: 'pipe',
      stderr: 'pipe',
      env: { ...process.env, GNAW_API_KEY: '' },
    });

    const input =
      JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: { protocolVersion: '2025-03-26' },
      }) +
      '\n' +
      JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }) +
      '\n' +
      JSON.stringify({
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: { name: 'fuel_status', arguments: {} },
      }) +
      '\n';

    proc.stdin.write(input);
    proc.stdin.end();

    const stdoutText = await new Response(proc.stdout).text();
    const lines = stdoutText
      .trim()
      .split(/\r?\n/)
      .map((l) => JSON.parse(l) as { id: number; result: any });

    expect(lines).toHaveLength(3);
    expect(lines[0].id).toBe(1);
    expect(lines[0].result.serverInfo.name).toBe('@GNAW/mcp');
    expect(lines[1].id).toBe(2);
    expect(lines[1].result.tools.map((t: { name: string }) => t.name)).toEqual([
      'fuel_status',
      'fuel_sync_stack',
      'fuel_try_sponsor',
    ]);
    expect(lines[2].id).toBe(3);
    expect(lines[2].result.content[0].text).toContain('scan');
  });
});
