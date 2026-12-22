import test from 'node:test';
import assert from 'node:assert/strict';
import {APP_CONFIG} from './appConfig';
import {CONTENT_TRACKS, isFreeTrack, isModuleFree} from './content';

test('free plan points to general track with 5 modules of 10 words and no daily limit', () => {
  assert.equal(APP_CONFIG.freeLimits.freeTrack, 'general');
  assert.equal(APP_CONFIG.freeLimits.generalModulesCount, 5);
  assert.equal(APP_CONFIG.freeLimits.generalWordsPerModule, 10);
  assert.equal(APP_CONFIG.freeLimits.lessonsPerDay, null);
  assert.equal(APP_CONFIG.freeLimits.unlockedModulesPerAxis, 0);

  const generalTrack = CONTENT_TRACKS.find((t) => t.id === 'general');
  assert.ok(generalTrack, 'general track exists');
  assert.equal(generalTrack.themes.length, 1);
  assert.equal(generalTrack.themes[0].modules.length, 5);
  for (const mod of generalTrack.themes[0].modules) {
    assert.equal(mod.free, true);
    assert.equal(mod.wordsCount, 10);
  }
});

test('every field track module is marked Plus (free: false)', () => {
  const fieldTracks = CONTENT_TRACKS.filter((t) => t.id !== 'general');
  assert.ok(fieldTracks.length >= 3);
  for (const track of fieldTracks) {
    assert.equal(isFreeTrack(track.id), false);
    for (const theme of track.themes) {
      for (const mod of theme.modules) {
        assert.equal(mod.free, false, `${track.id}/${theme.id}/${mod.id} should be Plus`);
        assert.equal(isModuleFree(track.id, theme.id, mod.id), false);
      }
    }
  }
});

test('isFreeTrack and isModuleFree treat general/anglais-general as free', () => {
  assert.equal(isFreeTrack('general'), true);
  assert.equal(isFreeTrack('anglais-general'), true);
  assert.equal(isFreeTrack('informatique'), false);

  for (const modId of ['module-1', 'module-2', 'module-3', 'module-4', 'module-5']) {
    assert.equal(isModuleFree('general', 'general-modules', modId), true);
    assert.equal(isModuleFree('anglais-general', 'universite', modId), true);
  }
});
