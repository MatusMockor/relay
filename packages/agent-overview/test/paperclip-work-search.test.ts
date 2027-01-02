import { AgentWorkSearchSchema } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PaperclipWorkWorld, refOf } from './support/paperclip-work-world';

const OTHER_COMPANY = '55555555-5555-4555-8555-555555555555';

let world: PaperclipWorkWorld;

const search = async (query: string) =>
  AgentWorkSearchSchema.parse(await world.source.search(query, world.signal));

beforeEach(async () => {
  world = await PaperclipWorkWorld.open();
});

afterEach(async () => {
  await world.close();
});

describe('searching older Paperclip tasks', () => {
  it('finds tasks by their title, text and files', async () => {
    const { board } = world;
    const title = board.addIssue({ title: 'Cenník tlačiarní', status: 'done' });
    const text = board.addIssue({ title: 'Nákup', status: 'cancelled' });
    board.addComment(text.id, 'Porovnal som cenník.');
    const file = board.addIssue({ title: 'Ponuky' });
    const attached = board.addFile(file.id, { originalFilename: 'cenník 2026.pdf' });
    board.addIssue({ title: 'Iné' });
    expect(await search('cenník')).toEqual({
      complete: true,
      hits: [
        {
          ref: refOf(title),
          title: 'Cenník tlačiarní',
          place: 'Acme Demo',
          code: 'ACM-1',
          at: title.updatedAt,
          state: 'done',
        },
        {
          ref: refOf(file),
          title: 'Ponuky',
          place: 'Acme Demo',
          code: 'ACM-3',
          at: attached.createdAt,
          state: null,
        },
        {
          ref: refOf(text),
          title: 'Nákup',
          place: 'Acme Demo',
          code: 'ACM-2',
          at: text.updatedAt,
          state: null,
        },
      ],
    });
  });

  it('shows a task once and leaves out agents', async () => {
    const issue = world.board.addIssue({ title: 'Robin pripraví web' });
    ['robin.pdf', 'robin.png'].forEach((originalFilename) =>
      world.board.addFile(issue.id, { originalFilename }),
    );
    const { hits } = await search('robin');
    expect(hits).toMatchObject([{ ref: refOf(issue), at: issue.updatedAt }]);
  });

  it('sends the words of the owner unchanged', async () => {
    const issue = world.board.addIssue({ title: 'A & B = 100 % #1' });
    expect((await search('A & B = 100 % #1')).hits).toMatchObject([{ ref: refOf(issue) }]);
  });

  it('says when a company has more results', async () => {
    Array.from({ length: 51 }, () => world.board.addIssue());
    const { hits, complete } = await search('prehľad');
    expect(hits).toHaveLength(50);
    expect(complete).toBe(false);
  });

  it('keeps the results of other companies when one refuses', async () => {
    const issue = world.board.addIssue();
    world.stub.companies = [
      { id: issue.companyId, name: 'Acme Demo', status: 'active' },
      { id: OTHER_COMPANY, name: 'Druhá', status: 'active' },
    ];
    world.board.searchedTooOften.add(OTHER_COMPANY);
    const { hits, complete } = await search('prehľad');
    expect(complete).toBe(false);
    expect(hits).toMatchObject([{ ref: refOf(issue) }]);
    world.board.searchedTooOften.add(issue.companyId);
    await expect(search('prehľad')).rejects.toMatchObject({
      status: 'offline',
      message: 'Paperclip má teraz priveľa požiadaviek. Skús to o chvíľu.',
    });
  });

  it('asks only the companies that are still active', async () => {
    await search('čokoľvek');
    expect(world.stub.requests.filter((request) => request.endsWith('/search'))).toHaveLength(1);
  });
});
