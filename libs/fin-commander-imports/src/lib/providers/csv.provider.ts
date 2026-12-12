import {
  FinCommanderImportPreview,
  FinCommanderImportProvider,
} from './fin-commander-import-registry.service';

export function parseAmountToCents(value: string | undefined): number {
  const parts = /^(\d{1,13})(?:\.(\d{1,2}))?$/.exec(value?.trim() ?? '');
  if (!parts)
    throw new Error(
      'Enter a nonnegative amount with at most two decimal places.'
    );
  return Number(parts[1]) * 100 + Number((parts[2] ?? '').padEnd(2, '0'));
}

// One record per line. Allow commas and escaped quotes inside quoted fields.
function fields(line: string): string[] {
  const result: string[] = [];
  let value = '',
    quoted = false,
    closed = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c !== '"') value += c;
      else if (line[i + 1] === '"') {
        value += '"';
        i++;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (c === ',') {
      result.push(value.trim());
      value = '';
      closed = false;
    } else if (c === '"' && !value && !closed) quoted = true;
    else if (c === '"' || closed) throw new Error('Check the CSV quotes.');
    else value += c;
  }
  if (quoted) throw new Error('Close the quoted field on this line.');
  return [...result, value.trim()];
}

export const csvImportProvider: FinCommanderImportProvider = {
  manifest: {
    id: 'csv',
    name: 'CSV Intake',
    description:
      'Paste exported transaction rows from a bank or card statement.',
    inputLabel: 'CSV rows',
    placeholder: 'date,description,amount,type,category',
  },
  async preview(input: string): Promise<FinCommanderImportPreview> {
    const rows = input
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    if (rows[0]?.toLowerCase() !== 'date,description,amount,type,category')
      throw new Error('Use the header date,description,amount,type,category.');
    if (rows.length < 2 || rows.length > 501)
      throw new Error('Include between 1 and 500 transaction rows.');
    const transactions = rows.slice(1).map((row, index) => {
      try {
        const cells = fields(row);
        if (cells.length !== 5) throw new Error('Expected five fields.');
        const [postedOn, description, amount, direction, category] = cells;
        const date = new Date(postedOn);
        if (
          !/^\d{4}-\d{2}-\d{2}$/.test(postedOn) ||
          !Number.isFinite(date.getTime()) ||
          date.toISOString().slice(0, 10) !== postedOn
        )
          throw new Error('Use a valid YYYY-MM-DD date.');
        if (!description) throw new Error('Enter a description.');
        const type = direction.toLowerCase();
        if (type !== 'credit' && type !== 'debit')
          throw new Error('Use credit or debit.');
        return {
          postedOn,
          description,
          amountCents: parseAmountToCents(amount),
          type: type as 'credit' | 'debit',
          category: category || 'Imported',
          payeeOrVendor: description,
        };
      } catch (error) {
        throw new Error(`Row ${index + 2}: ${(error as Error).message}`);
      }
    });
    return {
      providerId: 'csv',
      title: 'CSV preview',
      warnings: [],
      transactions,
    };
  },
};
