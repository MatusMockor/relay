import { describe, expect, it } from 'vitest';
import { CHAT_READ_TOOLS, MAIL_READ_TOOLS } from '../src/prompts/mail-tools';
import { ClaudeCliDialect } from '../src/runners/claude/claude-dialect';
import { CodexCliDialect } from '../src/runners/codex/codex-dialect';
import { offeredTools, offersChatTools } from '../src/runners/offered-tools';
import { TempRunWorkspaceFactory } from '../src/runners/run-workspace';
import { STDIO_TOOLS } from './support/ai-request';

const ALL_TOOLS = [...MAIL_READ_TOOLS, ...CHAT_READ_TOOLS];
const WITH_CHAT = { ...STDIO_TOOLS, chatTools: true };

const argsOf = async (dialect: ClaudeCliDialect | CodexCliDialect, endpoint = STDIO_TOOLS) => {
  const workspace = await new TempRunWorkspaceFactory().create();
  const { args } = await dialect.prepare({
    system: 'system',
    prompt: 'prompt',
    tools: offeredTools(ALL_TOOLS, endpoint),
    mailTools: endpoint,
    workspace,
  });
  await workspace.dispose();
  return args;
};

describe('offered agent tools', () => {
  it('keeps the exact mail tool list while the endpoint does not offer chat', () => {
    expect(offeredTools(ALL_TOOLS, STDIO_TOOLS)).toEqual(MAIL_READ_TOOLS);
    expect(offeredTools(ALL_TOOLS, { ...STDIO_TOOLS, chatTools: false })).toEqual(MAIL_READ_TOOLS);
    expect(offeredTools(ALL_TOOLS, null)).toEqual(MAIL_READ_TOOLS);
    expect(offersChatTools(null)).toBe(false);
  });

  it('allows the chat tools in Claude only when the endpoint offers them', async () => {
    const dialect = new ClaudeCliDialect(null);
    const off = await argsOf(dialect);
    const on = await argsOf(dialect, WITH_CHAT);

    expect(off.join(' ')).not.toContain('chat');
    expect(on[on.indexOf('--allowedTools') + 1]?.split(',')).toEqual(
      ALL_TOOLS.map((tool) => `mcp__mail__${tool}`),
    );
  });

  it('enables the chat tools in Codex only when the endpoint offers them', async () => {
    const dialect = new CodexCliDialect(null);
    const off = await argsOf(dialect);
    const on = await argsOf(dialect, WITH_CHAT);

    expect(off.join(' ')).not.toContain('chat');
    expect(on).toContain(
      `mcp_servers.mail.enabled_tools=[${ALL_TOOLS.map((tool) => `"${tool}"`).join(', ')}]`,
    );
  });

  it('offers no chat tool that could write', () => {
    expect(CHAT_READ_TOOLS.filter((tool) => !/^(list|get|search)_/.test(tool))).toEqual([]);
  });
});
