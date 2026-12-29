#!/usr/bin/env node
import { appendFileSync } from 'node:fs';
import { connect } from 'node:net';

const args = process.argv.slice(2);
appendFileSync(process.env.SSH_STUB_LOG, `${JSON.stringify(args)}\n`);

const target = args[args.indexOf('--') + 1];
const refusals = {
  'locked.test': 'user@locked.test: Permission denied (publickey).',
  'unknown.test': 'Host key verification failed.',
  'down.test': 'ssh: connect to host down.test port 22: Operation timed out',
};
const refusal = refusals[target.split('@').at(-1)];
if (refusal !== undefined) {
  process.stderr.write(`${refusal}\n`);
  process.exit(255);
}

const socket = connect(Number(args.at(-1)), args.at(-2));
socket.on('error', () => process.exit(1));
process.stdin.pipe(socket).pipe(process.stdout);
