const CONTROL = `${GOOGLE_STUB}/control`;
const POLL_DELAY_MS = 3000;
const MAX_POLLS = 15;

const answerOf = (response) => (response.status === 200 ? json(response.body) : null);

if (typeof TOKEN === 'string' && TOKEN !== '') {
  http.post(CONTROL, {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: TOKEN }),
  });
}

const countOf = (grants, name) => grants.filter((grant) => grant === name).length;

const read = () => {
  const answer = answerOf(http.get(CONTROL));
  const valid =
    answer !== null &&
    typeof answer === 'object' &&
    Array.isArray(answer.grants) &&
    Number.isInteger(answer.sinkRequests) &&
    Number.isInteger(answer.tokenRequests) &&
    Number.isInteger(answer.redirectsServed) &&
    answer.behavior !== null &&
    typeof answer.behavior === 'object';
  if (!valid) {
    return {
      error: 'The Google stub control did not answer its grants',
      grants: -1,
      codes: -1,
      refreshes: -1,
      sinkRequests: -1,
      tokenRequests: -1,
      redirects: -1,
      token: null,
    };
  }
  return {
    error: null,
    grants: answer.grants.length,
    codes: countOf(answer.grants, 'authorization_code'),
    refreshes: countOf(answer.grants, 'refresh_token'),
    sinkRequests: answer.sinkRequests,
    tokenRequests: answer.tokenRequests,
    redirects: answer.redirectsServed,
    token: answer.behavior.token,
  };
};

const target = typeof REFRESHES === 'string' ? Number(REFRESHES) : -1;
let stub = read();
for (let polls = 0; stub.error === null && stub.refreshes < target && polls < MAX_POLLS; polls++) {
  http.get(`${WEB}/e2e-wait?delay=${String(POLL_DELAY_MS)}`);
  stub = read();
}
if (stub.error !== null) {
  console.log(`[e2e] ${stub.error}`);
}
console.log(
  `[e2e] Google stub: ${String(stub.tokenRequests)} token requests, ${String(stub.redirects)} redirects, ${String(stub.codes)} code grants, ${String(stub.refreshes)} refresh grants, ${String(stub.sinkRequests)} sink requests, token ${String(stub.token)}`,
);
output.google = stub;
