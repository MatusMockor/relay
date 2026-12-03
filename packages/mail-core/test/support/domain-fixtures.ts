export const hostParserEdgeCases = [
  'a\tb.com',
  'a\nb.com',
  'a%41.com',
  '\u{1E5D0}.com',
  '1.2.3.4',
  '127.1',
  'a/b.com',
  'a?b.com',
  'a#b.com',
  'a@b.com',
  'a:b.com',
  'a\\b.com',
];

export const forbiddenCodePoints = [
  'ex|ample.com',
  'ex<ample>.com',
  'ex\u0001ample.com',
  'ex\u007fample.com',
];

export const bidiRuleViolations = ['ࡰx.com', '٠.com', '123.ישראל'];
