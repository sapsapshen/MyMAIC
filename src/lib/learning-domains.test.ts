import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  filterPresetsByDomains,
  getDomainGroupLabel,
  getDomainLabel,
  LEARNING_DOMAINS,
  LEARNING_DOMAIN_GROUPS,
  LEARNING_DOMAIN_GROUP_IDS,
  LEARNING_DOMAIN_IDS,
  type LearningDomainLanguage,
} from './learning-domains.ts';

const LANGUAGES: readonly LearningDomainLanguage[] = ['zh-CN', 'en-US', 'es-ES'];

/** Every domain now owns exactly one scoped requirement preset. */
const PRESET_IDS: string[] = LEARNING_DOMAIN_IDS.map((id) => `domain:${id}`);
const VALID_PRESET_IDS = new Set<string>(PRESET_IDS);

const LEGACY_DOMAIN_IDS = [
  'ai-foundations',
  'llm-applications',
  'agents',
  'multimodal',
  'ai-safety',
  'data-science',
  'education',
  'engineering',
];

const PRESETS = [
  ...LEARNING_DOMAIN_IDS.map((id) => ({ id: `domain:${id}` })),
  { id: 'transformer-attention-basics' },
];

describe('learning domains', () => {
  it('returns all presets when no domain is selected', () => {
    assert.deepEqual(filterPresetsByDomains(PRESETS, []), PRESETS);
  });

  it('filters to a single domain preset list', () => {
    const result = filterPresetsByDomains(PRESETS, ['domain:agents'.replace('domain:', '')]);
    assert.deepEqual(result.map((preset) => preset.id), ['domain:agents']);
  });

  it('unions multiple domains without duplicates', () => {
    const result = filterPresetsByDomains(PRESETS, ['ai-safety', 'education', 'ai-foundations']);
    const ids = result.map((preset) => preset.id);
    assert.deepEqual([...ids].sort(), [
      'domain:ai-foundations',
      'domain:ai-safety',
      'domain:education',
    ].sort());
    assert.equal(new Set(ids).size, ids.length);
  });

  it('provides complete trilingual labels and descriptions for every domain', () => {
    assert.ok(LEARNING_DOMAINS.length >= 22 && LEARNING_DOMAINS.length <= 26);
    assert.equal(new Set(LEARNING_DOMAIN_IDS).size, LEARNING_DOMAINS.length);
    for (const domain of LEARNING_DOMAINS) {
      for (const language of LANGUAGES) {
        assert.ok(domain.label[language]?.trim(), `${domain.id} label ${language}`);
        assert.ok(domain.description[language]?.trim(), `${domain.id} description ${language}`);
        assert.equal(getDomainLabel(domain.id, language), domain.label[language]);
      }
      assert.deepEqual(domain.presetIds, [`domain:${domain.id}`], `${domain.id} owns one scoped preset`);
      for (const presetId of domain.presetIds) {
        assert.ok(VALID_PRESET_IDS.has(presetId), `${domain.id} references ${presetId}`);
      }
      assert.ok(domain.groupId, `${domain.id} belongs to a stage group`);
    }
  });

  it('keeps seven stage groups with unique ids and unique domain ids', () => {
    assert.equal(LEARNING_DOMAIN_GROUPS.length, 7);
    assert.deepEqual(LEARNING_DOMAIN_GROUP_IDS, LEARNING_DOMAIN_GROUPS.map((group) => group.id));
    assert.equal(new Set(LEARNING_DOMAIN_GROUP_IDS).size, LEARNING_DOMAIN_GROUPS.length);

    assert.deepEqual(
      LEARNING_DOMAINS.map((domain) => domain.id),
      LEARNING_DOMAIN_GROUPS.flatMap((group) => group.domains.map((domain) => domain.id)),
    );
    assert.deepEqual(LEARNING_DOMAIN_IDS, LEARNING_DOMAINS.map((domain) => domain.id));

    for (const group of LEARNING_DOMAIN_GROUPS) {
      assert.ok(group.domains.length >= 3, `${group.id} has at least three domains`);
      assert.ok(group.domains.length <= 4, `${group.id} has at most four domains`);
      for (const language of LANGUAGES) {
        assert.ok(group.label[language]?.trim(), `${group.id} label ${language}`);
        assert.equal(getDomainGroupLabel(group.id, language), group.label[language]);
        if (group.description) assert.ok(group.description[language]?.trim(), `${group.id} description ${language}`);
      }
    }
  });

  it('keeps the eight original domain ids available', () => {
    for (const id of LEGACY_DOMAIN_IDS) {
      assert.ok(LEARNING_DOMAIN_IDS.includes(id), `${id} is still selectable`);
    }
  });
});


describe('scoped practice presets', () => {
  it('never leaks generic AI presets into a stage selection', () => {
    const result = filterPresetsByDomains(PRESETS, ['elementary-math']);
    assert.deepEqual(result.map((preset) => preset.id), ['domain:elementary-math']);
    assert.ok(!result.some((preset) => preset.id === 'transformer-attention-basics'));
  });
});

it('keeps custom domain ids when filtering presets', () => {
  const presets = [{ id: 'domain:custom:junior-robotics-ab12' }, { id: 'domain:junior-math' }];
  assert.deepEqual(
    filterPresetsByDomains(presets, ['custom:junior-robotics-ab12']).map((p) => p.id),
    ['domain:custom:junior-robotics-ab12'],
  );
});
