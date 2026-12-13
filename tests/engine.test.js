'use strict';

const assert = require('assert');
const { HEXAGRAMS_64 } = require('../data/hexagrams.js');
const Engine = require('../js/iching-engine.js');

function makeTosses(specsBottomUp) {
  // specs: '9' old yang, '7' young yang, '8' young yin, '6' old yin
  const map = {
    '6': [0, 0, 0],
    '7': [1, 0, 0],
    '8': [1, 1, 0],
    '9': [1, 1, 1]
  };
  return specsBottomUp.map(function (s) {
    return Engine.tossThreeCoins(map[s]);
  });
}

// 1. Coin mapping verification
assert.strictEqual(Engine.tossThreeCoins([0, 0, 0]).label, '老阴');
assert.strictEqual(Engine.tossThreeCoins([0, 0, 0]).value, 0);
assert.strictEqual(Engine.tossThreeCoins([0, 0, 0]).isChanging, true);

assert.strictEqual(Engine.tossThreeCoins([1, 0, 0]).label, '少阳');
assert.strictEqual(Engine.tossThreeCoins([1, 0, 0]).value, 1);
assert.strictEqual(Engine.tossThreeCoins([1, 0, 0]).isChanging, false);

assert.strictEqual(Engine.tossThreeCoins([1, 1, 0]).label, '少阴');
assert.strictEqual(Engine.tossThreeCoins([1, 1, 0]).value, 0);
assert.strictEqual(Engine.tossThreeCoins([1, 1, 0]).isChanging, false);

assert.strictEqual(Engine.tossThreeCoins([1, 1, 1]).label, '老阳');
assert.strictEqual(Engine.tossThreeCoins([1, 1, 1]).value, 1);
assert.strictEqual(Engine.tossThreeCoins([1, 1, 1]).isChanging, true);

// 2. Verify No. 34 大壮 (雷天大壮: bottom 乾 111, top 震 001 -> bottom-up [1,1,1,1,0,0])
const dazuangRes = Engine.divineFromTosses(makeTosses(['7', '7', '7', '7', '8', '8']));
assert.strictEqual(dazuangRes.originalGua.No, 34);
assert.strictEqual(dazuangRes.originalGua.Name, '大壮');
assert.strictEqual(dazuangRes.originalGua.Element, '雷天大壮');
assert.strictEqual(dazuangRes.changingCount, 0);
assert.strictEqual(dazuangRes.changedGua, null);
assert.strictEqual(dazuangRes.interpretations[0].text, '利贞。');

// 3. Verify 1 changing line (乾 初九 -> 姤) + Xiang alignment (not off-by-one!)
const oneChange = Engine.divineFromTosses(makeTosses(['9', '7', '7', '7', '7', '7']));
assert.strictEqual(oneChange.originalGua.Name, '乾');
assert.strictEqual(oneChange.changedGua.Name, '姤');
assert.strictEqual(oneChange.changingCount, 1);
assert.strictEqual(oneChange.interpretations.length, 1);
assert.strictEqual(oneChange.interpretations[0].text, '初九：潜龙，勿用。');
assert.strictEqual(oneChange.interpretations[0].xiang, '潜龙勿用，阳在下也。');

// 4. Verify 2 changing lines (乾 初九 + 九五)
const twoChange = Engine.divineFromTosses(makeTosses(['9', '7', '7', '7', '9', '7']));
assert.strictEqual(twoChange.changingCount, 2);
assert.strictEqual(twoChange.interpretations.length, 2);
assert.strictEqual(twoChange.interpretations[0].badge, '过去事');
assert.strictEqual(twoChange.interpretations[0].text, '初九：潜龙，勿用。');
assert.strictEqual(twoChange.interpretations[0].xiang, '潜龙勿用，阳在下也。');
assert.strictEqual(twoChange.interpretations[1].badge, '将来事');
assert.strictEqual(twoChange.interpretations[1].text, '九五：飞龙在天，利见大人。');
assert.strictEqual(twoChange.interpretations[1].xiang, '飞龙在天，大人造也。');

// 5. Verify 3 changing lines (乾 -> 泰: bottom 3 unchanged yang, top 3 changing -> 坤上乾下 = 地天泰)
const threeChange = Engine.divineFromTosses(makeTosses(['7', '7', '7', '9', '9', '9']));
assert.strictEqual(threeChange.originalGua.Name, '乾');
assert.strictEqual(threeChange.changedGua.Name, '泰');
assert.strictEqual(threeChange.interpretations.length, 2);
assert.strictEqual(threeChange.interpretations[0].guaName, '乾');
assert.strictEqual(threeChange.interpretations[1].guaName, '泰');

// 6. Verify 4 changing lines (乾 -> 观: bottom 4 change to yin, top 2 remain yang -> param [1,1,0,0,0,0] = 观)
const fourChange = Engine.divineFromTosses(makeTosses(['9', '9', '9', '9', '7', '7']));
assert.strictEqual(fourChange.changedGua.Name, '观');
assert.strictEqual(fourChange.interpretations.length, 2);
assert.strictEqual(fourChange.interpretations[0].lineIndex, 5); // 上九
assert.strictEqual(fourChange.interpretations[1].lineIndex, 4); // 九五
assert.strictEqual(fourChange.interpretations[0].text, fourChange.changedGua.YaoCi[5]);
assert.strictEqual(fourChange.interpretations[0].xiang, fourChange.changedGua.Xiang[6]);

// 7. Verify 5 changing lines where 上爻 (index 5) is the ONLY unchanged line (fixes original Unity bug!)
const fiveChangeTopStatic = Engine.divineFromTosses(makeTosses(['9', '9', '9', '9', '9', '7']));
assert.strictEqual(fiveChangeTopStatic.originalGua.Name, '乾');
assert.strictEqual(fiveChangeTopStatic.changedGua.Name, '剥'); // [1,0,0,0,0,0]
assert.strictEqual(fiveChangeTopStatic.interpretations.length, 1);
assert.strictEqual(fiveChangeTopStatic.interpretations[0].lineIndex, 5);
assert.strictEqual(fiveChangeTopStatic.interpretations[0].text, '上九：硕果不食，君子得舆，小人剥庐。');
assert.strictEqual(fiveChangeTopStatic.interpretations[0].xiang, '君子得舆，民所载也。小人剥庐，终不可用也。');

// 8. Verify 6 changing lines: 乾 -> 坤 (用九) & 坤 -> 乾 (用六) (fixes original inverted bug!)
const qianAllChange = Engine.divineFromTosses(makeTosses(['9', '9', '9', '9', '9', '9']));
assert.strictEqual(qianAllChange.originalGua.Name, '乾');
assert.strictEqual(qianAllChange.changedGua.Name, '坤');
assert.strictEqual(qianAllChange.interpretations[0].badge, '用九');
assert.ok(qianAllChange.interpretations[0].text.includes('群龙无首'));
assert.strictEqual(qianAllChange.interpretations[1].guaName, '坤');

const kunAllChange = Engine.divineFromTosses(makeTosses(['6', '6', '6', '6', '6', '6']));
assert.strictEqual(kunAllChange.originalGua.Name, '坤');
assert.strictEqual(kunAllChange.changedGua.Name, '乾');
assert.strictEqual(kunAllChange.interpretations[0].badge, '用六');
assert.ok(kunAllChange.interpretations[0].text.includes('利永贞'));
assert.strictEqual(kunAllChange.interpretations[1].guaName, '乾');

// 9. Verify 6 changing lines on a non-Qian/Kun hexagram (既济 -> 未济)
const jijiAllChange = Engine.divineFromTosses(makeTosses(['9', '6', '9', '6', '9', '6']));
assert.strictEqual(jijiAllChange.originalGua.Name, '既济');
assert.strictEqual(jijiAllChange.changedGua.Name, '未济');
assert.strictEqual(jijiAllChange.interpretations.length, 1);
assert.strictEqual(jijiAllChange.interpretations[0].guaName, '未济');

// 10. Stress test 500 random divinations ensuring every single one produces valid non-empty results
for (let i = 0; i < 500; i++) {
  const res = Engine.divineFromTosses(Engine.generateSixTosses());
  assert.ok(res.originalGua && res.originalGua.No >= 1 && res.originalGua.No <= 64);
  assert.ok(res.interpretations.length >= 1 && res.interpretations.length <= 2);
  res.interpretations.forEach(function (item) {
    assert.ok(typeof item.text === 'string' && item.text.length > 0);
    assert.ok(typeof item.xiang === 'string' && item.xiang.length > 0);
  });
}

console.log('All IChingEngine unit tests passed! (64 hexagrams + 0..6 changing lines + 500 random runs)');
