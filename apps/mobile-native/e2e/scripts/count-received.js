const response = http.get(`${WEB}/__greenmail/received`);
const answer = response.status === 200 ? json(response.body) : null;
const valid =
  answer !== null &&
  typeof answer === 'object' &&
  Number.isInteger(answer.count) &&
  answer.count >= 0 &&
  (answer.lastSubject === null || typeof answer.lastSubject === 'string');
output.received = valid
  ? { count: answer.count, lastSubject: answer.lastSubject }
  : { count: -1, lastSubject: null };
