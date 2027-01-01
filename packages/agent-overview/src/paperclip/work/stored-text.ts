export const withStoredLineBreaks = (text: string): string =>
  text.replaceAll('\\r\\n', '\n').replaceAll('\\n', '\n').replaceAll('\\r', '\n');
