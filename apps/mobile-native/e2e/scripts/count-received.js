const response = http.get(`${WEB}/__greenmail/received`);
const answer = response.status === 200 ? json(response.body) : null;
const isObject = answer !== null && typeof answer === 'object';
const valid =
  isObject &&
  answer.ok === true &&
  Number.isInteger(answer.count) &&
  answer.count >= 0 &&
  (answer.lastSubject === null || typeof answer.lastSubject === 'string');
const reported = isObject && answer.ok === false && typeof answer.error === 'string';
const error = reported
  ? answer.error
  : `The received route answered HTTP ${String(response.status)} without a valid count`;
if (!valid) {
  console.log(`[e2e] received mails could not be counted: ${error}`);
}
output.received = valid
  ? { count: answer.count, lastSubject: answer.lastSubject, error: null }
  : { count: -1, lastSubject: null, error };
