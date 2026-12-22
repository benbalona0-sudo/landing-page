import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {CONTENT_TRACKS} from './content';
import {MODULE_PREVIEWS, getModulePreview} from './previews';

function extractWordsFromJson(questions: Array<Record<string, any>>) {
  const map = new Map<
    string,
    {term_en: string; term_fr: string; example: string; hasDirectExample: boolean}
  >();
  for (const q of questions) {
    if (q.status !== 'validated') continue;
    const termEn = String(q.term_en || q.englishTerm || '').trim();
    if (!termEn) continue;
    const key = termEn.toLowerCase();
    let termFr = String(q.term_fr || '').trim();
    if (!termFr && q.type === 'qcm' && typeof q.question === 'string') {
      if (q.question.startsWith('Que signifie') && Array.isArray(q.choices)) {
        termFr = String(q.choices[q.answer_index] || '').trim();
      } else {
        const m = q.question.match(/Comment dit-on\s+«\s*([^»]+)\s*»/i);
        if (m) termFr = m[1].trim();
      }
    }
    if (!termFr && q.type === 'traduction' && q.prompt) {
      termFr = String(q.prompt).trim();
    }
    const directExample = String(q.example_en || q.exampleEn || q.hint || '').trim();
    const fallbackExample = String(q.explanation_fr || '').trim();
    if (!map.has(key)) {
      map.set(key, {
        term_en: termEn,
        term_fr: termFr,
        example: directExample || fallbackExample,
        hasDirectExample: Boolean(directExample),
      });
    } else {
      const cur = map.get(key)!;
      if (!cur.term_fr && termFr) cur.term_fr = termFr;
      if ((!cur.example || !cur.hasDirectExample) && directExample) {
        cur.example = directExample;
        cur.hasDirectExample = true;
      } else if (!cur.example && fallbackExample) {
        cur.example = fallbackExample;
      }
    }
  }
  return Array.from(map.values()).filter((w) => w.term_en && w.term_fr);
}

test('MODULE_PREVIEWS matches real counts and words from informatique content without inventing anything', () => {
  const infoTrack = CONTENT_TRACKS.find((t) => t.id === 'informatique');
  assert.ok(infoTrack);

  for (const theme of infoTrack.themes) {
    assert.ok(theme.file);
    const axisId = theme.file.split('/').pop()!.replace('.json', '');
    const raw = JSON.parse(fs.readFileSync(`public/content/${theme.file}`, 'utf8'));

    for (const mod of theme.modules) {
      const preview = getModulePreview('informatique', theme.id, mod.id);
      assert.ok(preview, `preview missing for ${axisId}/${mod.id}`);
      assert.equal(preview, getModulePreview('informatique', axisId, mod.id));

      const modQuestions = raw.questions.filter((q: any) => q.module === mod.id);
      const realWords = extractWordsFromJson(modQuestions);

      assert.equal(preview.wordCount, realWords.length);
      assert.ok(preview.previewTerms.length >= 1 && preview.previewTerms.length <= 5);

      const byTerm = new Map(realWords.map((w) => [w.term_en, w]));
      const sampleReal = byTerm.get(preview.sample.term_en);
      assert.ok(sampleReal, `sample term_en "${preview.sample.term_en}" must exist in content`);
      assert.equal(preview.sample.term_fr, sampleReal.term_fr);
      assert.equal(preview.sample.example, sampleReal.example);

      for (const term of preview.previewTerms) {
        assert.equal(typeof term, 'string');
        assert.ok(byTerm.has(term), `preview term "${term}" must exist in content`);
        assert.notEqual(term, preview.sample.term_en);
      }
    }
  }

  assert.equal(Object.keys(MODULE_PREVIEWS).length, 12);
});
