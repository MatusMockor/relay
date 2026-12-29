import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';

export interface ToolDefinition<Backend, Name extends string, Shape extends z.ZodRawShape> {
  readonly name: Name;
  readonly title: string;
  readonly description: string;
  readonly readOnly: boolean;
  readonly inputShape: Shape;
  execute(args: z.infer<z.ZodObject<Shape>>, backend: Backend): Promise<unknown>;
}

export interface Tool<Backend, Name extends string> {
  readonly name: Name;
  register(server: McpServer, backend: Backend): void;
}

export class ToolInputError extends Error {}

export function defineTool<Backend, Name extends string, Shape extends z.ZodRawShape>(
  definition: ToolDefinition<Backend, Name, Shape>,
): Tool<Backend, Name> {
  const schema = z.object(definition.inputShape);
  const inputSchema: z.ZodType<Record<string, unknown>> = schema;
  return {
    name: definition.name,
    register: (server, backend) => {
      server.registerTool(
        definition.name,
        {
          title: definition.title,
          description: definition.description,
          inputSchema,
          annotations: {
            readOnlyHint: definition.readOnly,
            destructiveHint: false,
            idempotentHint: definition.readOnly,
            openWorldHint: false,
          },
        },
        (args: unknown) => toolResult(() => definition.execute(schema.parse(args), backend)),
      );
    },
  };
}

async function toolResult(run: () => Promise<unknown>): Promise<CallToolResult> {
  try {
    const payload = await run();
    return { content: [{ type: 'text', text: JSON.stringify(payload) }] };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Relay tool failed';
    return { isError: true, content: [{ type: 'text', text: message }] };
  }
}
