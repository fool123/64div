'use strict';

const assert = require('assert');
const Engine = require('../js/iching-engine.js');
const Storage = require('../js/storage.js');

function makeMockStorage() {
  const data = {};
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; }
  };
}

const mockBackend = makeMockStorage();
const store = Storage.createStore(mockBackend);

// 1. Default user exists
const defaultUser = store.getCurrentUser();
assert.ok(defaultUser.id);
assert.strictEqual(defaultUser.name, '默认问卦人');
assert.strictEqual(store.getRecords().length, 0);

// 2. Create two distinct users and verify isolation
const alice = store.createUser('林黛玉');
assert.strictEqual(store.getCurrentUser().name, '林黛玉');

const res1 = Engine.divineFromTosses(Engine.generateSixTosses());
const recAlice = store.saveRecord(res1, { question: '今日桃花运如何？', mode: 'ritual' });
assert.strictEqual(store.getRecords(alice.id).length, 1);
assert.strictEqual(store.getRecords(defaultUser.id).length, 0);

const bob = store.createUser('贾宝玉');
const res2 = Engine.divineFromTosses(Engine.generateSixTosses());
store.saveRecord(res2, { question: '秋试能否高中？', mode: 'instant' });
assert.strictEqual(store.getRecords(bob.id).length, 1);
assert.strictEqual(store.getRecords(alice.id).length, 1);

// 3. Reload store from same backend (simulating reopening browser)
const reloaded = Storage.createStore(mockBackend);
assert.strictEqual(reloaded.getCurrentUser().name, '贾宝玉');
assert.strictEqual(reloaded.getUsers().length, 3);
assert.strictEqual(reloaded.getRecords(alice.id)[0].question, '今日桃花运如何？');
assert.strictEqual(reloaded.getRecords(bob.id)[0].question, '秋试能否高中？');

// 4. Update note & search filter
reloaded.switchUser(alice.id);
reloaded.updateRecordNote(recAlice.id, '三日后果然有喜讯');
assert.strictEqual(reloaded.getRecords(alice.id, { query: '喜讯' }).length, 1);
assert.strictEqual(reloaded.getRecords(alice.id, { query: '不存在的词' }).length, 0);

// 5. Export and import into a fresh store
const backupJson = reloaded.exportData('all');
const freshStore = Storage.createStore(makeMockStorage());
const stats = freshStore.importData(backupJson);
assert.strictEqual(stats.importedUsers, 2); // 林黛玉 & 贾宝玉 (默认问卦人 merged by name)
assert.strictEqual(stats.importedRecords, 2);

// Re-importing same backup should deduplicate cleanly (0 new records)
const statsDup = freshStore.importData(backupJson);
assert.strictEqual(statsDup.importedUsers, 0);
assert.strictEqual(statsDup.importedRecords, 0);

// 6. Clear current user does not affect others
reloaded.clearUserRecords(alice.id);
assert.strictEqual(reloaded.getRecords(alice.id).length, 0);
assert.strictEqual(reloaded.getRecords(bob.id).length, 1);

console.log('All DivinationStorage unit tests passed!');
