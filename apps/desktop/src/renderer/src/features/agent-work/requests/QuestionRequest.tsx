import { QuestionChoices } from './QuestionChoices';
import { RequestBar } from './RequestBar';
import { RequestText } from './RequestText';
import type { RequestProps } from './request-props';

export function QuestionRequest({ request, blocked }: RequestProps<'question'>) {
  return (
    <RequestBar
      request={request}
      label="Otázka"
      blocked={blocked}
      text={<RequestText text={request.text} />}
    >
      <QuestionChoices request={request} blocked={blocked} />
    </RequestBar>
  );
}
