const STEP_MS = 5000;
const total = Number(MS);
for (let waited = 0; waited < total; waited += STEP_MS) {
  http.get(`${WEB}/e2e-wait?delay=${String(Math.min(STEP_MS, total - waited))}`);
}
