import type { AttachmentPicker } from '../files/attachment-picker';
import type { IpcInvokeHandlers } from '@relay/local-runtime/ipc';

export const createAttachmentPickerHandlers = (picker: AttachmentPicker): IpcInvokeHandlers => ({
  'app.pickAttachments': ({ budgetBytes }) => picker.pick(budgetBytes),
});
