import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  filterPresetsByDomains,
  getDomainLabel,
  LEARNING_DOMAINS,
  LEARNING_DOMAIN_IDS,
  type LearningDomainLanguage,
} from './learning-domains.ts';

const LANGUAGES: readonly LearningDomainLanguage[] = ['zh-CN', 'en-US', 'es-ES'];

const PRESETS = [
  { id: 'transformer-attention-basics' },
  { id: 'prompt-engineering-workshop' },
  { id: 'ai-safety-practice' },
  { id: 'oc:ms-genai-beginners' },
  { id: 'oc:ms-agents-beginners' },
  { id: 'unmapped-preset' },
];

describe('learning domains', () => {
  it('returns all presets when no domain is selected', () => {
    assert.deepEqual(filterPresetsByDomains(PRESETS, []), PRESETS);
  });

  it('filters to a single domain preset list', () => {
    const result = filterPresetsByDomains(PRESETS, ['agents']);
    assert.deepEqual(result.map((preset) => preset.id), ['oc:ms-agents-beginners']);
  });

  it('unions multiple domains without duplicates', () => {
    const result = filterPresetsByDomains(PRESETS, ['ai-safety', 'education', 'ai-foundations']);
    const ids = result.map((preset) => preset.id);
    assert.deepEqual(ids, [
      'transformer-attention-basics',
      'prompt-engineering-workshop',
      'ai-safety-practice',
      'oc:ms-genai-beginners',
    ]);
    assert.equal(new Set(ids).size, ids.length);
  });

  it('provides complete trilingual labels and descriptions for every domain', () => {
    assert.equal(LEARNING_DOMAINS.length, 8);
    assert.equal(new Set(LEARNING_DOMAIN_IDS).size, 8);
    for (const domain of LEARNING_DOMAINS) {
      for (const language of LANGUAGES) {
        assert.ok(domain.label[language]?.trim(), `${domain.id} label ${language}`);
        assert.ok(domain.description[language]?.trim(), `${domain.id} description ${language}`);
        assert.equal(getDomainLabel(domain.id, language), domain.label[language]);
      }
      assert.ok(domain.presetIds.length >= 1, `${domain.id} has at least one preset`);
    }
  });
});
