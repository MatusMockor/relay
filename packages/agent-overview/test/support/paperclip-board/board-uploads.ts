import { type BoardCall, type BoardReply, type BoardRoute, fail, ok } from './board-types';
import type { PaperclipBoard } from './paperclip-board';

const LIMIT = 10 * 1024 * 1024;

const uploadedFile = async ({ bytes, contentType }: BoardCall): Promise<File | null> => {
  const form = await new Response(new Uint8Array(bytes), {
    headers: { 'content-type': contentType },
  })
    .formData()
    .catch(() => null);
  const file = form?.get('file');
  return file instanceof File ? file : null;
};

export const uploadRoutes = (board: PaperclipBoard): BoardRoute[] => [
  {
    method: 'POST',
    path: /^\/api\/companies\/([^/]+)\/issues\/([^/]+)\/attachments$/,
    handle: async (call): Promise<BoardReply> => {
      const issue = board.issue(call.ids[1] ?? '');
      if (issue === undefined) {
        return fail(404, 'Issue not found');
      }
      if (issue.companyId !== call.ids[0]) {
        return fail(422, 'Issue does not belong to company');
      }
      const file = await uploadedFile(call);
      if (file === null) {
        return fail(400, "Missing file field 'file'");
      }
      if (file.size > LIMIT) {
        return fail(422, 'Attachment is larger than the 10 MB limit');
      }
      if (file.size === 0) {
        return fail(422, 'Attachment is empty');
      }
      const { bytes: _bytes, ...stored } = board.addFile(issue.id, {
        originalFilename: file.name.split(/[\\/]/).at(-1) ?? '',
        contentType: file.type,
        bytes: Buffer.from(await file.arrayBuffer()),
      });
      return ok(stored, 201);
    },
  },
];
