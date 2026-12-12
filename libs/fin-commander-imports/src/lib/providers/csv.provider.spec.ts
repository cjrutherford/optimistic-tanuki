import { csvImportProvider, parseAmountToCents } from './csv.provider';

describe('parseAmountToCents', () => {
  it('parses whole-dollar strings into integer cents', () => {
    expect(parseAmountToCents('1000')).toBe(100000);
  });

  it('parses fractional-dollar strings into integer cents without float drift', () => {
    expect(parseAmountToCents('84.52')).toBe(8452);
    expect(parseAmountToCents('5.5')).toBe(550);
    // 19.99 * 100 famously drifts to 1998.9999 as a float; rounding fixes it.
    expect(parseAmountToCents('19.99')).toBe(1999);
  });

  it('trims surrounding whitespace before parsing', () => {
    expect(parseAmountToCents('  12.34  ')).toBe(1234);
  });

  it.each(['bad', '', undefined, '1e3', '-2', '1.234', '12abc'])(
    'rejects malformed amount %s',
    (value) => {
      expect(() => parseAmountToCents(value)).toThrow();
    }
  );
});

describe('csvImportProvider', () => {
  it('produces integer-cents amounts for each parsed row', async () => {
    const preview = await csvImportProvider.preview(
      [
        'date,description,amount,type,category',
        '2026-04-11,Neighborhood Market,84.52,debit,Groceries',
        '2026-04-12,Client payment,1500,credit,Income',
      ].join('\n')
    );

    expect(preview.transactions).toHaveLength(2);
    expect(preview.transactions[0].amountCents).toBe(8452);
    expect(preview.transactions[1].amountCents).toBe(150000);
    for (const transaction of preview.transactions) {
      expect(Number.isInteger(transaction.amountCents)).toBe(true);
    }
  });

  it.each([
    '2026-04-11,Bad row,,debit,X',
    '2026-02-30,Coffee,3,debit,X',
    '2026-01-01,Coffee,1,other,X',
    '2026-01-01,Coffee,1,debit,X,extra',
  ])('rejects the entire preview at the malformed row %s', async (row) => {
    await expect(
      csvImportProvider.preview(
        'date,description,amount,type,category\n2026-04-11,Good,1,credit,X\n' +
          row
      )
    ).rejects.toThrow('Row 3');
  });
  it('allows quoted descriptions with commas', async () => {
    const preview = await csvImportProvider.preview(
      'date,description,amount,type,category\n2026-04-11,"Cafe, Inc.",1.05,debit,X'
    );
    expect(preview.transactions[0].description).toBe('Cafe, Inc.');
  });
});
