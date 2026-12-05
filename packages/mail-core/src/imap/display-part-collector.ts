import { sectionOf, type Sections, type StructureNode } from './body-text-responses';
import { type DisplayContent, hasContentType } from './display-mime';
import type { DisplayGroup, DisplayLeaf } from './display-sections';

export const MAX_HEADER_BYTES = 256 * 1024;
export const MAX_MESSAGE_HEADER_BYTES = 64 * 1024;

type LeafValues = readonly (Buffer | null)[];

const isPresent = (value: Buffer | null): value is Buffer => value !== null;

export class PartCollector {
  private readonly leaves = new Map<StructureNode, Buffer>();
  private readonly messageHeaders = new Map<StructureNode, Buffer>();
  private readonly leafHeaders = new Map<StructureNode, Buffer>();
  private topHeader: Buffer = Buffer.alloc(0);
  private received = 0;
  private body = 0;
  private whole = true;
  private over = false;

  constructor(private readonly maxBytes: number) {}

  header(value: Buffer | null): boolean {
    if (value === null) {
      return false;
    }
    this.received += value.length;
    if (value.length > MAX_HEADER_BYTES) {
      this.over = true;
      return false;
    }
    this.topHeader = value;
    return true;
  }

  required(sections: Sections, leaves: readonly DisplayLeaf[]): boolean {
    const values = leaves.map((leaf) => sectionOf(sections, leaf.section));
    this.count(values);
    if (!values.every(isPresent)) {
      return false;
    }
    if (this.underReported(values, leaves)) {
      this.over = true;
      return false;
    }
    this.keep(values, leaves);
    return true;
  }

  optional(sections: Sections, group: DisplayGroup, messageHeader: Buffer | null): void {
    const values = group.leaves.map((leaf) => sectionOf(sections, leaf.section));
    this.count([...values, messageHeader]);
    if (!this.usableHeader(group, messageHeader) || !values.every(isPresent)) {
      this.whole = false;
      return;
    }
    if (this.underReported(values, group.leaves)) {
      this.whole = false;
      return;
    }
    if (group.digest) {
      this.keepDigestItem(values, group, messageHeader);
      return;
    }
    this.keep(values, group.leaves);
    if (group.message !== null && messageHeader !== null) {
      this.messageHeaders.set(group.message, messageHeader);
    }
  }

  missed(): void {
    this.whole = false;
  }

  fits(bytes: number): boolean {
    return this.body + bytes <= this.maxBytes;
  }

  oversized(): boolean {
    return this.over;
  }

  complete(): boolean {
    return this.whole;
  }

  bytes(): number {
    return this.received;
  }

  content(): DisplayContent {
    return {
      header: this.topHeader,
      leaves: this.leaves,
      messageHeaders: this.messageHeaders,
      leafHeaders: this.leafHeaders,
    };
  }

  private keepDigestItem(
    values: readonly Buffer[],
    group: DisplayGroup,
    header: Buffer | null,
  ): void {
    const leaf = group.leaves[0];
    if (header === null || leaf === undefined || hasContentType(header)) {
      return;
    }
    this.keep(values, group.leaves);
    this.leafHeaders.set(leaf.node, header);
  }

  private usableHeader(group: DisplayGroup, header: Buffer | null): boolean {
    if (group.headerSection === null) {
      return true;
    }
    return header !== null && header.length <= MAX_MESSAGE_HEADER_BYTES;
  }

  private count(values: LeafValues): void {
    this.received += values.reduce((total, value) => total + (value?.length ?? 0), 0);
  }

  private underReported(values: readonly Buffer[], leaves: readonly DisplayLeaf[]): boolean {
    return values.some((value, index) => value.length > (leaves[index]?.size ?? 0));
  }

  private keep(values: readonly Buffer[], leaves: readonly DisplayLeaf[]): void {
    values.forEach((value, index) => {
      const leaf = leaves[index];
      if (leaf === undefined) {
        return;
      }
      if (value.length < leaf.size) {
        this.whole = false;
      }
      this.body += value.length;
      this.leaves.set(leaf.node, value);
    });
  }
}
