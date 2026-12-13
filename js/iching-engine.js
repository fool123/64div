/**
 * 周易铜钱取爻与变爻解卦核心引擎
 * 提取并重构自原 Unity 工程 GameManager.cs 与 AnswerManager.cs
 */
(function (root) {
  'use strict';

  function getData() {
    if (typeof module !== 'undefined' && module.exports) {
      return require('../data/hexagrams.js');
    }
    return {
      BAGUA_DATA: root.BAGUA_DATA || [],
      HEXAGRAMS_64: root.HEXAGRAMS_64 || []
    };
  }

  const LINE_NAMES_YANG = ['初九', '九二', '九三', '九四', '九五', '上九'];
  const LINE_NAMES_YIN = ['初六', '六二', '六三', '六四', '六五', '上六'];
  const LINE_POSITIONS = ['初爻', '二爻', '三爻', '四爻', '五爻', '上爻'];

  function secureRandomBit() {
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      const buf = new Uint8Array(1);
      crypto.getRandomValues(buf);
      return buf[0] & 1;
    }
    return Math.random() < 0.5 ? 0 : 1;
  }

  /**
   * 投掷三枚铜钱，生成一爻
   * 0 = 阴(字面)，1 = 阳(背面)
   * sum = 0 -> 老阴(6, 阴爻变爻)
   * sum = 1 -> 少阳(7, 阳爻不变)
   * sum = 2 -> 少阴(8, 阴爻不变)
   * sum = 3 -> 老阳(9, 阳爻变爻)
   */
  function tossThreeCoins(customCoins) {
    const coins = Array.isArray(customCoins) && customCoins.length === 3
      ? customCoins.map(function (c) { return c ? 1 : 0; })
      : [secureRandomBit(), secureRandomBit(), secureRandomBit()];

    const sum = coins[0] + coins[1] + coins[2];

    switch (sum) {
      case 0:
        return { coins: coins, sum: 0, value: 0, isChanging: true, num: 6, type: 'old_yin', label: '老阴', mark: '×' };
      case 1:
        return { coins: coins, sum: 1, value: 1, isChanging: false, num: 7, type: 'young_yang', label: '少阳', mark: '' };
      case 2:
        return { coins: coins, sum: 2, value: 0, isChanging: false, num: 8, type: 'young_yin', label: '少阴', mark: '' };
      case 3:
      default:
        return { coins: coins, sum: 3, value: 1, isChanging: true, num: 9, type: 'old_yang', label: '老阳', mark: '○' };
    }
  }

  /**
   * 一键生成六爻（自下而上：索引 0 为初爻，索引 5 为上爻）
   */
  function generateSixTosses() {
    const tosses = [];
    for (let i = 0; i < 6; i++) {
      tosses.push(tossThreeCoins());
    }
    return tosses;
  }

  function paramToCode(topDownParam) {
    return (
      topDownParam[0] * 32 +
      topDownParam[1] * 16 +
      topDownParam[2] * 8 +
      topDownParam[3] * 4 +
      topDownParam[4] * 2 +
      topDownParam[5]
    );
  }

  function findHexagramByParam(topDownParam) {
    const { HEXAGRAMS_64 } = getData();
    const code = paramToCode(topDownParam);
    for (let i = 0; i < HEXAGRAMS_64.length; i++) {
      if (paramToCode(HEXAGRAMS_64[i].Param) === code) {
        return HEXAGRAMS_64[i];
      }
    }
    return null;
  }

  function findHexagramByNo(no) {
    const { HEXAGRAMS_64 } = getData();
    return HEXAGRAMS_64.find(function (g) { return g.No === no; }) || null;
  }

  function getTrigrams(topDownParam) {
    const { BAGUA_DATA } = getData();
    const upperKey = topDownParam.slice(0, 3).join('');
    const lowerKey = topDownParam.slice(3, 6).join('');
    return {
      upper: BAGUA_DATA.find(function (b) { return b.key === upperKey; }) || null,
      lower: BAGUA_DATA.find(function (b) { return b.key === lowerKey; }) || null
    };
  }

  function getLineLabel(bottomIdx, gua) {
    // gua.Param is top-down; bottomIdx 0 = Param[5]
    const val = gua.Param[5 - bottomIdx];
    return val === 1 ? LINE_NAMES_YANG[bottomIdx] : LINE_NAMES_YIN[bottomIdx];
  }

  /**
   * 完整解卦：根据六次投掷（自下而上，0=初爻..5=上爻）计算本卦、之卦、变爻及解读条目
   */
  function divineFromTosses(tossesBottomUp) {
    if (!Array.isArray(tossesBottomUp) || tossesBottomUp.length !== 6) {
      throw new Error('需要完整的六爻投掷结果（长度为 6）');
    }

    const sixYaoBottomUp = tossesBottomUp.map(function (t) { return t.value ? 1 : 0; });
    const changingBottomIndices = [];
    for (let i = 0; i < 6; i++) {
      if (tossesBottomUp[i].isChanging) {
        changingBottomIndices.push(i);
      }
    }

    // 转为自上而下，匹配 Answer.json 的 Param 格式
    const originalParam = sixYaoBottomUp.slice().reverse();
    const originalGua = findHexagramByParam(originalParam);
    if (!originalGua) {
      throw new Error('未匹配到本卦，编码：' + paramToCode(originalParam));
    }

    const changingTopDownIndices = changingBottomIndices.map(function (idx) { return 5 - idx; });
    const changingSetBottom = new Set(changingBottomIndices);
    const count = changingBottomIndices.length;

    let changedParam = null;
    let changedGua = null;
    if (count > 0) {
      changedParam = originalParam.map(function (val, topIdx) {
        const bottomIdx = 5 - topIdx;
        return changingSetBottom.has(bottomIdx) ? (val === 0 ? 1 : 0) : val;
      });
      changedGua = findHexagramByParam(changedParam);
    }

    let ruleTitle = '';
    let ruleNote = '';
    const interpretations = [];

    switch (count) {
      case 0:
        ruleTitle = '无变爻 · 占本卦卦辞';
        ruleNote = '六爻皆静，以本卦卦辞与大象断之。';
        interpretations.push({
          badge: '本卦',
          role: '本卦「' + originalGua.Name + '」卦辞',
          guaNo: originalGua.No,
          guaName: originalGua.Name,
          text: originalGua.Mean,
          xiang: originalGua.Summary
        });
        break;

      case 1: {
        const idx = changingBottomIndices[0];
        const lineName = getLineLabel(idx, originalGua);
        ruleTitle = '一爻变 · 占本卦变爻';
        ruleNote = '仅一爻动，以本卦「' + lineName + '」爻辞与小象断之。';
        interpretations.push({
          badge: lineName,
          role: '本卦「' + originalGua.Name + '」· ' + lineName,
          guaNo: originalGua.No,
          guaName: originalGua.Name,
          lineIndex: idx,
          text: originalGua.YaoCi[idx],
          xiang: originalGua.Xiang[idx + 1]
        });
        break;
      }

      case 2: {
        const low = changingBottomIndices[0];
        const high = changingBottomIndices[1];
        const lowName = getLineLabel(low, originalGua);
        const highName = getLineLabel(high, originalGua);
        ruleTitle = '二爻变 · 本卦二变爻合参';
        ruleNote = '二爻同动，下爻「' + lowName + '」照鉴过去与现状，上爻「' + highName + '」指向将来与趋势。';
        interpretations.push({
          badge: '过去事',
          role: '本卦「' + originalGua.Name + '」· ' + lowName + '（下变爻）',
          guaNo: originalGua.No,
          guaName: originalGua.Name,
          lineIndex: low,
          text: originalGua.YaoCi[low],
          xiang: originalGua.Xiang[low + 1]
        });
        interpretations.push({
          badge: '将来事',
          role: '本卦「' + originalGua.Name + '」· ' + highName + '（上变爻）',
          guaNo: originalGua.No,
          guaName: originalGua.Name,
          lineIndex: high,
          text: originalGua.YaoCi[high],
          xiang: originalGua.Xiang[high + 1]
        });
        break;
      }

      case 3:
        ruleTitle = '三爻变 · 本卦与之卦合参';
        ruleNote = '三爻动而势转，以本卦「' + originalGua.Name + '」察过去之因，以之卦「' + changedGua.Name + '」断将来之果。';
        interpretations.push({
          badge: '过去事',
          role: '本卦「' + originalGua.Name + '」卦辞',
          guaNo: originalGua.No,
          guaName: originalGua.Name,
          text: originalGua.Mean,
          xiang: originalGua.Summary
        });
        interpretations.push({
          badge: '将来事',
          role: '之卦「' + changedGua.Name + '」卦辞',
          guaNo: changedGua.No,
          guaName: changedGua.Name,
          text: changedGua.Mean,
          xiang: changedGua.Summary
        });
        break;

      case 4: {
        const unchanged = [];
        for (let i = 0; i < 6; i++) {
          if (!changingSetBottom.has(i)) {
            unchanged.push(i);
          }
        }
        const lowUnchanged = unchanged[0];
        const highUnchanged = unchanged[1];
        const highName = getLineLabel(highUnchanged, changedGua);
        const lowName = getLineLabel(lowUnchanged, changedGua);
        ruleTitle = '四爻变 · 占之卦二不变爻';
        ruleNote = '四爻皆动，变多静少，取之卦「' + changedGua.Name + '」二不变爻合参，以下爻「' + lowName + '」为主。';
        interpretations.push({
          badge: '过去事',
          role: '之卦「' + changedGua.Name + '」· ' + highName + '（上静爻·参）',
          guaNo: changedGua.No,
          guaName: changedGua.Name,
          lineIndex: highUnchanged,
          text: changedGua.YaoCi[highUnchanged],
          xiang: changedGua.Xiang[highUnchanged + 1]
        });
        interpretations.push({
          badge: '将来事',
          role: '之卦「' + changedGua.Name + '」· ' + lowName + '（下静爻·主）',
          guaNo: changedGua.No,
          guaName: changedGua.Name,
          lineIndex: lowUnchanged,
          text: changedGua.YaoCi[lowUnchanged],
          xiang: changedGua.Xiang[lowUnchanged + 1]
        });
        break;
      }

      case 5: {
        let unchangedIdx = 0;
        for (let i = 0; i < 6; i++) {
          if (!changingSetBottom.has(i)) {
            unchangedIdx = i;
            break;
          }
        }
        const lineName = getLineLabel(unchangedIdx, changedGua);
        ruleTitle = '五爻变 · 占之卦唯一不变爻';
        ruleNote = '五爻皆动，唯余一静爻，以之卦「' + changedGua.Name + '」之「' + lineName + '」断之。';
        interpretations.push({
          badge: lineName,
          role: '之卦「' + changedGua.Name + '」· ' + lineName + '（静爻）',
          guaNo: changedGua.No,
          guaName: changedGua.Name,
          lineIndex: unchangedIdx,
          text: changedGua.YaoCi[unchangedIdx],
          xiang: changedGua.Xiang[unchangedIdx + 1]
        });
        break;
      }

      case 6:
        if (originalGua.No === 1) {
          ruleTitle = '六爻全变 · 乾卦用九';
          ruleNote = '乾卦六爻皆为老阳，特以「用九」断之，并参之卦「坤」卦辞。';
          interpretations.push({
            badge: '用九',
            role: '乾卦 · 用九',
            guaNo: 1,
            guaName: '乾',
            text: originalGua.YaoCi[6],
            xiang: originalGua.Xiang[7]
          });
          interpretations.push({
            badge: '之卦',
            role: '之卦「坤」卦辞',
            guaNo: changedGua.No,
            guaName: changedGua.Name,
            text: changedGua.Mean,
            xiang: changedGua.Summary
          });
        } else if (originalGua.No === 2) {
          ruleTitle = '六爻全变 · 坤卦用六';
          ruleNote = '坤卦六爻皆为老阴，特以「用六」断之，并参之卦「乾」卦辞。';
          interpretations.push({
            badge: '用六',
            role: '坤卦 · 用六',
            guaNo: 2,
            guaName: '坤',
            text: originalGua.YaoCi[6],
            xiang: originalGua.Xiang[7]
          });
          interpretations.push({
            badge: '之卦',
            role: '之卦「乾」卦辞',
            guaNo: changedGua.No,
            guaName: changedGua.Name,
            text: changedGua.Mean,
            xiang: changedGua.Summary
          });
        } else {
          ruleTitle = '六爻全变 · 占之卦卦辞';
          ruleNote = '六爻皆动，全卦翻覆，以之卦「' + changedGua.Name + '」卦辞与大象断之。';
          interpretations.push({
            badge: '之卦',
            role: '之卦「' + changedGua.Name + '」卦辞',
            guaNo: changedGua.No,
            guaName: changedGua.Name,
            text: changedGua.Mean,
            xiang: changedGua.Summary
          });
        }
        break;
    }

    return {
      tosses: tossesBottomUp.map(function (t, i) {
        return {
          lineIndex: i,
          positionName: LINE_POSITIONS[i],
          lineLabel: getLineLabel(i, originalGua),
          coins: t.coins.slice(),
          sum: t.sum,
          value: t.value,
          isChanging: t.isChanging,
          num: t.num,
          type: t.type,
          label: t.label,
          mark: t.mark
        };
      }),
      originalGua: originalGua,
      originalTrigrams: getTrigrams(originalParam),
      changedGua: changedGua,
      changedTrigrams: changedParam ? getTrigrams(changedParam) : null,
      changingCount: count,
      changingBottomIndices: changingBottomIndices,
      changingTopDownIndices: changingTopDownIndices,
      ruleTitle: ruleTitle,
      ruleNote: ruleNote,
      interpretations: interpretations
    };
  }

  const IChingEngine = {
    LINE_POSITIONS: LINE_POSITIONS,
    tossThreeCoins: tossThreeCoins,
    generateSixTosses: generateSixTosses,
    paramToCode: paramToCode,
    findHexagramByParam: findHexagramByParam,
    findHexagramByNo: findHexagramByNo,
    getTrigrams: getTrigrams,
    getLineLabel: getLineLabel,
    divineFromTosses: divineFromTosses
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = IChingEngine;
  } else {
    root.IChingEngine = IChingEngine;
  }
})(typeof window !== 'undefined' ? window : globalThis);
