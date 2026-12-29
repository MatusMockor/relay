import { CHAT_READ_TOOLS } from '@relay/ai';
import { CHAT_TOOLS } from '@relay/mcp-mail';
import { describe, expect, it } from 'vitest';

describe('chat tool names', () => {
  it('allows the CLI exactly the tools the MCP server registers', () => {
    expect([...CHAT_READ_TOOLS].sort()).toEqual(CHAT_TOOLS.map((tool) => tool.name).sort());
  });
});
