import { request } from 'node:http';
import { testInfra } from '@relay/config/test-infra';

const { greenmail } = testInfra;

export interface GreenMailReply {
  readonly status: number;
  readonly body: string;
}

export const callGreenMail = (
  method: string,
  path: string,
  body?: string,
): Promise<GreenMailReply> =>
  new Promise((resolve, reject) => {
    const call = request(
      new URL(path, greenmail.apiUrl),
      { method, agent: false, headers: { 'content-type': 'application/json' } },
      (response) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => chunks.push(chunk));
        response.on('end', () => {
          resolve({ status: response.statusCode ?? 0, body: Buffer.concat(chunks).toString() });
        });
      },
    );
    call.on('error', reject);
    call.end(body);
  });
