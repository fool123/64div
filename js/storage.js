/**
 * 多用户占卜档案与历史记录本地存储层
 * 支持：多用户切换/新建/改名/删除、用户独立历史记录、检索与应验批注、JSON 备份导出/导入
 */
(function (root) {
  'use strict';

  const STORAGE_KEY = 'zhouyi_64div_store_v1';
  const MAX_RECORDS_PER_USER = 200;

  function createMemoryStorage() {
    const map = {};
    return {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(map, k) ? map[k] : null; },
      setItem: function (k, v) { map[k] = String(v); },
      removeItem: function (k) { delete map[k]; }
    };
  }

  function resolveStorage(customStorage) {
    if (customStorage) return customStorage;
    try {
      if (typeof localStorage !== 'undefined') {
        const probe = '__zhouyi_probe__';
        localStorage.setItem(probe, '1');
        localStorage.removeItem(probe);
        return localStorage;
      }
    } catch (e) {
      // Fallback to in-memory storage if localStorage is blocked
    }
    return createMemoryStorage();
  }

  function genId(prefix) {
    return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function formatTimestamp(date) {
    const d = date instanceof Date ? date : new Date(date);
    const pad = function (n) { return n < 10 ? '0' + n : String(n); };
    return (
      d.getFullYear() + '-' +
      pad(d.getMonth() + 1) + '-' +
      pad(d.getDate()) + ' ' +
      pad(d.getHours()) + ':' +
      pad(d.getMinutes())
    );
  }

  function defaultPreferences() {
    return {
      theme: 'paper',
      divinationMode: 'ritual',
      fontSize: 'md',
      fastAnim: false,
      soundEnabled: true
    };
  }

  function createStore(customStorage) {
    const backend = resolveStorage(customStorage);

    function createDefaultState() {
      const now = new Date().toISOString();
      const defaultUser = {
        id: genId('u'),
        name: '默认问卦人',
        createdAt: now,
        lastActiveAt: now
      };
      const recordsByUser = {};
      recordsByUser[defaultUser.id] = [];
      return {
        version: 1,
        currentUserId: defaultUser.id,
        users: [defaultUser],
        recordsByUser: recordsByUser,
        preferences: defaultPreferences()
      };
    }

    function loadState() {
      try {
        const raw = backend.getItem(STORAGE_KEY);
        if (!raw) {
          const fresh = createDefaultState();
          persistState(fresh);
          return fresh;
        }
        const parsed = JSON.parse(raw);
        if (!parsed || !Array.isArray(parsed.users) || parsed.users.length === 0) {
          const fresh = createDefaultState();
          persistState(fresh);
          return fresh;
        }
        if (!parsed.recordsByUser || typeof parsed.recordsByUser !== 'object') {
          parsed.recordsByUser = {};
        }
        parsed.users.forEach(function (u) {
          if (!Array.isArray(parsed.recordsByUser[u.id])) {
            parsed.recordsByUser[u.id] = [];
          }
        });
        if (!parsed.users.some(function (u) { return u.id === parsed.currentUserId; })) {
          parsed.currentUserId = parsed.users[0].id;
        }
        parsed.preferences = Object.assign(defaultPreferences(), parsed.preferences || {});
        return parsed;
      } catch (e) {
        const fresh = createDefaultState();
        persistState(fresh);
        return fresh;
      }
    }

    function persistState(state) {
      backend.setItem(STORAGE_KEY, JSON.stringify(state));
    }

    let state = loadState();

    function getUsers() {
      return state.users.map(function (u) {
        return Object.assign({}, u, {
          recordCount: (state.recordsByUser[u.id] || []).length
        });
      });
    }

    function getCurrentUser() {
      const u = state.users.find(function (item) { return item.id === state.currentUserId; }) || state.users[0];
      return Object.assign({}, u, {
        recordCount: (state.recordsByUser[u.id] || []).length
      });
    }

    function createUser(rawName) {
      const name = String(rawName || '').trim();
      if (!name) {
        throw new Error('请输入用户名称');
      }
      if (name.length > 20) {
        throw new Error('用户名称不能超过 20 个字');
      }
      const exists = state.users.some(function (u) {
        return u.name.toLowerCase() === name.toLowerCase();
      });
      if (exists) {
        throw new Error('已存在同名用户，可直接切换或更换名称');
      }
      const now = new Date().toISOString();
      const user = {
        id: genId('u'),
        name: name,
        createdAt: now,
        lastActiveAt: now
      };
      state.users.push(user);
      state.recordsByUser[user.id] = [];
      state.currentUserId = user.id;
      persistState(state);
      return getCurrentUser();
    }

    function switchUser(userId) {
      const found = state.users.find(function (u) { return u.id === userId; });
      if (!found) {
        throw new Error('未找到指定用户档案');
      }
      found.lastActiveAt = new Date().toISOString();
      state.currentUserId = found.id;
      persistState(state);
      return getCurrentUser();
    }

    function renameUser(userId, rawName) {
      const name = String(rawName || '').trim();
      if (!name) throw new Error('用户名称不能为空');
      if (name.length > 20) throw new Error('用户名称不能超过 20 个字');
      const target = state.users.find(function (u) { return u.id === userId; });
      if (!target) throw new Error('未找到指定用户档案');
      const duplicate = state.users.some(function (u) {
        return u.id !== userId && u.name.toLowerCase() === name.toLowerCase();
      });
      if (duplicate) throw new Error('该名称已被其他用户使用');
      target.name = name;
      persistState(state);
      return getCurrentUser();
    }

    function deleteUser(userId) {
      const idx = state.users.findIndex(function (u) { return u.id === userId; });
      if (idx === -1) return getCurrentUser();
      state.users.splice(idx, 1);
      delete state.recordsByUser[userId];
      if (state.users.length === 0) {
        const now = new Date().toISOString();
        const fallback = {
          id: genId('u'),
          name: '默认问卦人',
          createdAt: now,
          lastActiveAt: now
        };
        state.users.push(fallback);
        state.recordsByUser[fallback.id] = [];
        state.currentUserId = fallback.id;
      } else if (state.currentUserId === userId) {
        state.currentUserId = state.users[0].id;
      }
      persistState(state);
      return getCurrentUser();
    }

    function saveRecord(divinationResult, options) {
      const opts = options || {};
      const userId = opts.userId || state.currentUserId;
      if (!state.recordsByUser[userId]) {
        state.recordsByUser[userId] = [];
      }
      const now = new Date();
      const orig = divinationResult.originalGua;
      const chg = divinationResult.changedGua;

      const record = {
        id: genId('r'),
        userId: userId,
        createdAt: now.toISOString(),
        timestampDisplay: formatTimestamp(now),
        question: String(opts.question || '').trim(),
        mode: opts.mode || 'ritual',
        originalGua: {
          No: orig.No,
          Name: orig.Name,
          Element: orig.Element,
          Unicode: orig.Unicode,
          Param: orig.Param.slice(),
          Mean: orig.Mean,
          Summary: orig.Summary
        },
        changedGua: chg ? {
          No: chg.No,
          Name: chg.Name,
          Element: chg.Element,
          Unicode: chg.Unicode,
          Param: chg.Param.slice(),
          Mean: chg.Mean,
          Summary: chg.Summary
        } : null,
        changingCount: divinationResult.changingCount,
        changingBottomIndices: divinationResult.changingBottomIndices.slice(),
        tosses: divinationResult.tosses.map(function (t) {
          return {
            lineIndex: t.lineIndex,
            positionName: t.positionName,
            lineLabel: t.lineLabel,
            coins: t.coins.slice(),
            value: t.value,
            isChanging: t.isChanging,
            num: t.num,
            label: t.label,
            mark: t.mark
          };
        }),
        ruleTitle: divinationResult.ruleTitle,
        ruleNote: divinationResult.ruleNote,
        interpretations: divinationResult.interpretations.map(function (it) {
          return Object.assign({}, it);
        }),
        note: ''
      };

      const list = state.recordsByUser[userId];
      list.unshift(record);
      if (list.length > MAX_RECORDS_PER_USER) {
        list.length = MAX_RECORDS_PER_USER;
      }

      const activeUser = state.users.find(function (u) { return u.id === userId; });
      if (activeUser) {
        activeUser.lastActiveAt = now.toISOString();
      }

      persistState(state);
      return record;
    }

    function getRecords(userId, filters) {
      const uid = userId || state.currentUserId;
      const list = state.recordsByUser[uid] || [];
      const f = filters || {};
      const query = String(f.query || '').trim().toLowerCase();
      const changingFilter = f.changingFilter || 'all';

      return list.filter(function (rec) {
        if (changingFilter === 'static' && rec.changingCount !== 0) return false;
        if (changingFilter === 'changing' && rec.changingCount === 0) return false;
        if (query) {
          const hay = [
            rec.question || '',
            rec.originalGua ? rec.originalGua.Name : '',
            rec.originalGua ? rec.originalGua.Element : '',
            rec.changedGua ? rec.changedGua.Name : '',
            rec.ruleTitle || '',
            rec.note || '',
            (rec.interpretations || []).map(function (i) { return (i.text || '') + ' ' + (i.xiang || ''); }).join(' ')
          ].join(' ').toLowerCase();
          if (hay.indexOf(query) === -1) return false;
        }
        return true;
      });
    }

    function updateRecordNote(recordId, note, userId) {
      const uid = userId || state.currentUserId;
      const list = state.recordsByUser[uid] || [];
      const target = list.find(function (r) { return r.id === recordId; });
      if (!target) return null;
      target.note = String(note || '').trim();
      persistState(state);
      return target;
    }

    function deleteRecord(recordId, userId) {
      const uid = userId || state.currentUserId;
      const list = state.recordsByUser[uid] || [];
      const idx = list.findIndex(function (r) { return r.id === recordId; });
      if (idx === -1) return false;
      list.splice(idx, 1);
      persistState(state);
      return true;
    }

    function clearUserRecords(userId) {
      const uid = userId || state.currentUserId;
      state.recordsByUser[uid] = [];
      persistState(state);
    }

    function getPreferences() {
      return Object.assign({}, state.preferences);
    }

    function updatePreferences(patch) {
      state.preferences = Object.assign({}, state.preferences, patch || {});
      persistState(state);
      return getPreferences();
    }

    function exportData(scope) {
      const isCurrentOnly = scope === 'current';
      if (isCurrentOnly) {
        const user = state.users.find(function (u) { return u.id === state.currentUserId; });
        const map = {};
        map[user.id] = state.recordsByUser[user.id] || [];
        return JSON.stringify({
          app: 'zhouyi-64div',
          version: 1,
          exportedAt: new Date().toISOString(),
          scope: 'user',
          users: [user],
          recordsByUser: map
        }, null, 2);
      }
      return JSON.stringify({
        app: 'zhouyi-64div',
        version: 1,
        exportedAt: new Date().toISOString(),
        scope: 'all',
        users: state.users,
        recordsByUser: state.recordsByUser
      }, null, 2);
    }

    function importData(jsonString) {
      let parsed;
      try {
        parsed = JSON.parse(jsonString);
      } catch (e) {
        throw new Error('JSON 格式无效，无法导入');
      }
      if (!parsed || !Array.isArray(parsed.users) || !parsed.recordsByUser) {
        throw new Error('备份文件结构不匹配，请选择本程序导出的备份文件');
      }

      let importedUsers = 0;
      let importedRecords = 0;

      parsed.users.forEach(function (incomingUser) {
        if (!incomingUser || !incomingUser.name) return;
        const incomingList = Array.isArray(parsed.recordsByUser[incomingUser.id])
          ? parsed.recordsByUser[incomingUser.id]
          : [];

        let targetUser = state.users.find(function (u) {
          return u.id === incomingUser.id || u.name.toLowerCase() === incomingUser.name.trim().toLowerCase();
        });

        if (!targetUser) {
          targetUser = {
            id: incomingUser.id || genId('u'),
            name: incomingUser.name.trim().slice(0, 20),
            createdAt: incomingUser.createdAt || new Date().toISOString(),
            lastActiveAt: incomingUser.lastActiveAt || new Date().toISOString()
          };
          state.users.push(targetUser);
          state.recordsByUser[targetUser.id] = [];
          importedUsers++;
        }

        const existing = state.recordsByUser[targetUser.id] || [];
        const existingIds = new Set(existing.map(function (r) { return r.id; }));

        incomingList.forEach(function (rec) {
          if (!rec || !rec.originalGua) return;
          const rid = rec.id || genId('r');
          if (!existingIds.has(rid)) {
            existing.push(Object.assign({}, rec, { id: rid, userId: targetUser.id }));
            existingIds.add(rid);
            importedRecords++;
          }
        });

        existing.sort(function (a, b) {
          return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
        });
        if (existing.length > MAX_RECORDS_PER_USER) {
          existing.length = MAX_RECORDS_PER_USER;
        }
        state.recordsByUser[targetUser.id] = existing;
      });

      persistState(state);
      return { importedUsers: importedUsers, importedRecords: importedRecords };
    }

    return {
      getUsers: getUsers,
      getCurrentUser: getCurrentUser,
      createUser: createUser,
      switchUser: switchUser,
      renameUser: renameUser,
      deleteUser: deleteUser,
      saveRecord: saveRecord,
      getRecords: getRecords,
      updateRecordNote: updateRecordNote,
      deleteRecord: deleteRecord,
      clearUserRecords: clearUserRecords,
      getPreferences: getPreferences,
      updatePreferences: updatePreferences,
      exportData: exportData,
      importData: importData
    };
  }

  const DivinationStorage = {
    createStore: createStore,
    formatTimestamp: formatTimestamp
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = DivinationStorage;
  } else {
    root.DivinationStorage = DivinationStorage;
  }
})(typeof window !== 'undefined' ? window : globalThis);
