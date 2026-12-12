// Each position pairs the same item across two independent binary ratings.
export function score(a, b) {
  if (![a, b].every(s => typeof s === 'string' && /^[01]+$/.test(s)) || a.length !== b.length)
    throw new Error('Expected two aligned nonempty binary strings of equal length');
  const cells = [0, 0, 0, 0];
  for (let i = 0; i < a.length; i++) cells[2 * Number(a[i]) + Number(b[i])]++;
  const [n00, n01, n10, n11] = cells;
  // Keep products exact even for a very large input.
  const n = BigInt(a.length);
  const observed = BigInt(n00 + n11);
  const chance = BigInt(n00 + n01) * BigInt(n00 + n10)
               + BigInt(n10 + n11) * BigInt(n01 + n11);
  const denominator = n * n - chance;
  return {
    cells,
    agreement: fraction(observed, n),
    expected: fraction(chance, n * n),
    kappa: denominator === 0n ? null : fraction(n * observed - chance, denominator),
  };
}

function fraction(x, y) {
  let a = x < 0n ? -x : x, b = y;
  while (b) [a, b] = [b, a % b];
  return y === a ? String(x / a) : String(x / a) + '/' + String(y / a);
}

const advice = {
  balanced: 'Both raters used each category five times. Compare the skewed batch before generalizing from the observed rate.',
  skewed: 'Each rater marked just one positive, on different items. There are no shared positives. Check the off-diagonal cells before interpreting the high raw agreement.',
  constant: 'Both raters used just one identical category. The chance term reaches one. Report the counts and leave kappa undefined.',
};

export function card(name, pair) {
  const { cells, agreement, expected, kappa } = score(pair.a, pair.b);
  return [
    '# ' + name + ' batch',
    '',
    'Synthetic binary ratings before adjudication. Rows follow rater A, columns follow B.',
    'Counts in order 00, 01, 10, 11 = ' + cells.join(', ') + '.',
    'Observed agreement = ' + agreement + '. Expected agreement = ' + expected + '.',
    "Unweighted Cohen’s kappa = " + (kappa ?? 'undefined') + '.',
    '',
    advice[name],
    '',
  ].join('\n');
}
