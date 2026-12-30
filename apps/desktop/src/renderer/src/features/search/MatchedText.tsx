import { MarkedText } from '../list/Highlight';
import { matchMarks } from './match-words';

export function MatchedText({ text, query }: { readonly text: string; readonly query: string }) {
  return <MarkedText text={text} marks={matchMarks(text, query)} />;
}
