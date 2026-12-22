import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ONBOARDING_MICRO_DEMO,
  buildOnboardingRoadmap,
  getDailyGoalMeta,
  getLevelAdaptation,
  getTrackHighlight,
} from './onboarding';

test('ONBOARDING_MICRO_DEMO uses a real bundled word with exactly one correct answer', () => {
  assert.equal(ONBOARDING_MICRO_DEMO.termEn, 'computer');
  assert.equal(ONBOARDING_MICRO_DEMO.termFr, 'ordinateur');
  const correct = ONBOARDING_MICRO_DEMO.choices.filter((c) => c.isCorrect);
  assert.equal(correct.length, 1);
  assert.equal(correct[0].label, 'ordinateur');
});

test('getTrackHighlight reflects real APP_CONFIG and MODULE_PREVIEWS counts', () => {
  const general = getTrackHighlight('anglais-general');
  assert.equal(general.wordCount, 50);
  assert.match(general.summary, /5 modules gratuits/);

  const info = getTrackHighlight('informatique');
  assert.equal(info.wordCount, 280);
  assert.deepEqual(info.themes, ['Culture', 'Python', 'Web', 'Logique']);
});

test('buildOnboardingRoadmap computes realistic days from daily pace without fake stats', () => {
  const easy = buildOnboardingRoadmap({
    track: 'informatique',
    level: 'debutant',
    dailyGoal: 1,
  });
  assert.equal(easy.minutesPerDay, 5);
  assert.equal(easy.wordsPerDay, 5);
  assert.equal(easy.generalWordsTotal, 50);
  assert.equal(easy.daysToFinishGeneral, 10);
  assert.equal(easy.fieldWordsWaiting, 280);

  const regular = buildOnboardingRoadmap({
    track: 'informatique',
    level: 'intermediaire',
    dailyGoal: 2,
  });
  assert.equal(regular.daysToFinishGeneral, 5);

  const serious = buildOnboardingRoadmap({
    track: 'anglais-general',
    level: 'avance',
    dailyGoal: 3,
  });
  assert.equal(serious.daysToFinishGeneral, 4);
  assert.match(getLevelAdaptation('avance'), /points|erreurs/);
  assert.equal(getDailyGoalMeta(3).label, 'Sérieux');
});
