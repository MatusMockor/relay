import { Lexer, type Token } from 'marked';

export const MAX_INLINE_LENGTH = 10_000;

export class BoundedLexer extends Lexer {
  override inlineTokens(src: string, tokens: Token[] = []): Token[] {
    if (src.length <= MAX_INLINE_LENGTH) {
      return super.inlineTokens(src, tokens);
    }
    tokens.push({ type: 'text', raw: src, text: src, escaped: false });
    return tokens;
  }
}
