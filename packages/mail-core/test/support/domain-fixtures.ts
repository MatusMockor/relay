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

export const arabicNumberLeadingLabels = ['٠.com', '\u0661\u0662.example'];

export const bidiRuleViolations = ['ࡰx.com', '123.ישראל', ...arabicNumberLeadingLabels];

export const uts46IgnoredCodePoints = [
  'a\u00adb.com',
  'a\u034fb.com',
  'a\u180bb.com',
  'a\u200bb.com',
  'a\u2060b.com',
  'a\ufe0fb.com',
  'a\ufeffb.com',
  'a\u{E0100}b.com',
];

export const uts46CaseMapping = [
  'ΟΣ1.example',
  'ος1.example',
  '\u03D2.example',
  'ς.example',
  'İ.example',
];

export const invalidALabels = ['xn--iñvalid.com', 'xn--zz.com', 'xn--ab-5da.com', 'xn--.com'];

export const aLabelValidation = ['XN--BCHER-KVA.example', 'a.xn--p1ai'];

export const uts46ParityCases = [
  ...uts46IgnoredCodePoints,
  ...uts46CaseMapping,
  ...aLabelValidation,
];
