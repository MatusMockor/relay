import { Markdown } from '../markdown/Markdown';
import { MultipleChoice } from './MultipleChoice';
import { RequestBar } from './RequestBar';
import type { RequestProps } from './request-props';
import { SingleChoice } from './SingleChoice';

export function QuestionRequest({ request, blocked }: RequestProps<'question'>) {
  const Choice = request.multiple && request.options.length > 0 ? MultipleChoice : SingleChoice;
  return (
    <RequestBar
      requestId={request.id}
      label="Otázka"
      blocked={blocked}
      text={<Markdown text={request.text} />}
    >
      <Choice request={request} blocked={blocked} />
    </RequestBar>
  );
}
