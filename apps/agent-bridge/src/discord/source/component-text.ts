import { ComponentType } from '@discordjs/core';
import { z } from 'zod';

const TextDisplaySchema = z.object({
  type: z.literal(ComponentType.TextDisplay),
  content: z.string(),
});
const ParentSchema = z.object({ components: z.array(z.unknown()) });

export const componentTexts = (components: readonly unknown[]): string[] =>
  components.flatMap((component) => {
    const text = TextDisplaySchema.safeParse(component);
    if (text.success) {
      return [text.data.content];
    }
    const parent = ParentSchema.safeParse(component);
    return parent.success ? componentTexts(parent.data.components) : [];
  });
