import type { Tokens } from 'marked';
import { MarkdownInlines } from './MarkdownInlines';

const alignOf = (cell: Tokens.TableCell) =>
  cell.align === null ? undefined : { textAlign: cell.align };

export function MarkdownTable({ table }: { readonly table: Tokens.Table }) {
  return (
    <div className="aw-table" role="group" aria-label="Tabuľka" tabIndex={0}>
      <table>
        <thead>
          <tr>
            {table.header.map((cell, index) => (
              <th key={index} scope="col" style={alignOf(cell)}>
                <MarkdownInlines tokens={cell.tokens} depth={0} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, line) => (
            <tr key={line}>
              {row.map((cell, index) => (
                <td key={index} style={alignOf(cell)}>
                  <MarkdownInlines tokens={cell.tokens} depth={0} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
