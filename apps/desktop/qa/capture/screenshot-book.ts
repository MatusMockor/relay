import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ElectronApplication, Page } from 'playwright';
import { screenPicture } from './screen-picture';
import { freshScenarioDir } from './screenshot-dir';

const slugOf = (name: string): string =>
  name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9.]+/g, '-')
    .replace(/^-+|-+$/g, '');

export class ScreenshotBook {
  private taken = 0;

  private constructor(
    private readonly page: Page,
    readonly dir: string,
  ) {}

  static async open(page: Page, scenario: string): Promise<ScreenshotBook> {
    return new ScreenshotBook(page, await freshScenarioDir(scenario));
  }

  forPage(page: Page): ScreenshotBook {
    const book = new ScreenshotBook(page, this.dir);
    book.taken = this.taken;
    return book;
  }

  async take(name: string): Promise<string> {
    const file = this.nextFile(name);
    await this.page.screenshot({ path: file });
    return file;
  }

  async takeScreen(name: string, electron: ElectronApplication): Promise<string> {
    const file = this.nextFile(name);
    await writeFile(file, await screenPicture(electron));
    return file;
  }

  private nextFile(name: string): string {
    this.taken += 1;
    const file = join(this.dir, `${String(this.taken).padStart(2, '0')}-${slugOf(name)}.png`);
    console.error(`screenshot ${file}`);
    return file;
  }
}
