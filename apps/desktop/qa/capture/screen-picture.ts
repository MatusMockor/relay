import type { ElectronApplication } from 'playwright';

export const screenPicture = async (electron: ElectronApplication): Promise<Buffer> => {
  const encoded = await electron.evaluate(async ({ BrowserWindow, desktopCapturer, screen }) => {
    const { size } = screen.getPrimaryDisplay();
    const [source] = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: size });
    const bounds = BrowserWindow.getAllWindows()[0]?.getBounds() ?? { x: 0, y: 0, ...size };
    return source?.thumbnail.crop(bounds).toPNG().toString('base64') ?? '';
  });
  return Buffer.from(encoded, 'base64');
};
