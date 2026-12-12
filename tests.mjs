import { test } from 'node:test';
import assert from 'node:assert/strict';
import { score } from './agreement.mjs';
import pairs from './pairs.json' with { type: 'json' };

const expected = {
  balanced: [[4,1,1,4], '4/5', '1/2', '3/5'],
  skewed: [[8,1,1,0], '4/5', '41/50', '-1/9'],
  constant: [[10,0,0,0], '1', '1', null],
};
for (const [name, {a,b}] of Object.entries(pairs)) {
  test(name, () => {
    const [cells, agreement, chance, kappa] = expected[name];
    assert.deepEqual(score(a,b), {cells, agreement, expected:chance, kappa});
  });
}
test('unequal marginals and rater symmetry', () => {
  assert.equal(score('0001','0111').kappa,'1/5');
  assert.equal(score('0111','0001').kappa,'1/5');
});
test('complete reversal', () => assert.equal(score('01','10').kappa,'-1'));
test('perfect agreement with both classes', () => assert.equal(score('01','01').kappa,'1'));
test('an unpaired or missing label stops scoring', () => {
  for (const [a,b] of [['',''],['0','01'],['1?','10'],['00','0 '],[null,'1']])
    assert.throws(() => score(a,b), /aligned/);
});
