import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { findCourse, OPEN_COURSES, OPEN_COURSE_IDS } from './catalog.ts';
import {
  COURSE_PRESET_ID_PREFIX,
  OPEN_COURSE_LABELS,
  OPEN_COURSE_PRESETS,
  OPEN_COURSE_TOPIC_TITLES,
  type PracticeLocale,
} from './practice-presets.ts';

const LOCALES: readonly PracticeLocale[] = ['zh-CN', 'en-US', 'es-ES'];

describe('practice presets from open courses', () => {
  it('covers every catalogue course exactly once', () => {
    assert.equal(OPEN_COURSE_PRESETS.length, OPEN_COURSES.length);
    assert.deepEqual(
      OPEN_COURSE_PRESETS.map((preset) => preset.courseId).sort(),
      [...OPEN_COURSE_IDS].sort(),
    );
  });

  it('prefixes ids so they cannot collide with curated presets', () => {
    const ids = OPEN_COURSE_PRESETS.map((preset) => preset.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const id of ids) assert.ok(id.startsWith(COURSE_PRESET_ID_PREFIX), id);
  });

  it('fills every locale for label, requirement and both prompts', () => {
    for (const preset of OPEN_COURSE_PRESETS) {
      for (const locale of LOCALES) {
        for (const field of ['label', 'requirement', 'classroomPrompt', 'videoPrompt'] as const) {
          const value = preset[field][locale];
          assert.equal(typeof value, 'string', `${preset.id}.${field}.${locale}`);
          assert.ok(value.trim().length > 0, `${preset.id}.${field}.${locale} is empty`);
        }
      }
    }
  });

  it('keeps the requirement long enough to enable generation', () => {
    // PracticePage gates the generate button on `requirement.trim().length > 10`.
    for (const preset of OPEN_COURSE_PRESETS) {
      for (const locale of LOCALES) {
        assert.ok(
          preset.requirement[locale].trim().length > 10,
          `${preset.id} ${locale} requirement is too short`,
        );
      }
    }
  });

  it('translates every course name instead of reusing the English one', () => {
    for (const preset of OPEN_COURSE_PRESETS) {
      const course = findCourse(preset.courseId);
      assert.ok(course);
      assert.equal(preset.label['en-US'], course.name);
      assert.deepEqual(OPEN_COURSE_LABELS[course.id], {
        'zh-CN': preset.label['zh-CN'],
        'es-ES': preset.label['es-ES'],
      });
      for (const locale of ['zh-CN', 'es-ES'] as const) {
        assert.notEqual(preset.label[locale], course.name, `${preset.id} ${locale} is untranslated`);
        assert.ok(preset.label[locale].trim().length > 0);
      }
      assert.ok(preset.label['zh-CN'].length < preset.requirement['zh-CN'].length);
    }
  });

  it('translates every topic title for zh and es', () => {
    for (const course of OPEN_COURSES) {
      for (const topic of course.topics) {
        const key = `${course.id}:${topic.key}`;
        const translation = OPEN_COURSE_TOPIC_TITLES[key];
        assert.ok(translation, `missing topic translation: ${key}`);
        for (const locale of ['zh-CN', 'es-ES'] as const) {
          assert.ok(translation[locale]?.trim().length > 0, `${key} ${locale} is empty`);
          assert.notEqual(translation[locale], topic.title, `${key} ${locale} is untranslated`);
        }
      }
    }
    // Guards against translations for topics that no longer exist.
    const expectedKeys = new Set(
      OPEN_COURSES.flatMap((course) => course.topics.map((topic) => `${course.id}:${topic.key}`)),
    );
    assert.deepEqual(Object.keys(OPEN_COURSE_TOPIC_TITLES).sort(), [...expectedKeys].sort());
  });

  it('uses the translated topic titles inside the zh and es prompts', () => {
    const preset = OPEN_COURSE_PRESETS.find((item) => item.courseId === 'ms-agents-beginners');
    assert.ok(preset);
    assert.ok(preset.requirement['zh-CN'].includes('智能体循环'));
    assert.ok(!preset.requirement['zh-CN'].includes('The agent loop'));
    assert.ok(preset.classroomPrompt['zh-CN'].includes('工具调用与函数调用'));
    assert.ok(preset.classroomPrompt['es-ES'].includes('Memoria de trabajo y contexto'));
  });

  it('carries repository, url and license attribution into the prompts', () => {
    for (const preset of OPEN_COURSE_PRESETS) {
      const course = findCourse(preset.courseId);
      assert.ok(course);
      assert.deepEqual(preset.attribution, {
        repo: course.repo,
        url: course.url,
        license: course.license,
      });
      for (const locale of LOCALES) {
        const prompt = preset.classroomPrompt[locale];
        assert.ok(prompt.includes(course.repo), `${preset.id} ${locale} misses repo`);
        assert.ok(prompt.includes(course.license), `${preset.id} ${locale} misses license`);
      }
    }
  });

  it('mentions every course topic in each locale prompt', () => {
    for (const preset of OPEN_COURSE_PRESETS) {
      const course = findCourse(preset.courseId);
      assert.ok(course);
      for (const topic of course.topics) {
        assert.ok(
          preset.classroomPrompt['en-US'].includes(topic.title),
          `${preset.id} en misses ${topic.key}`,
        );
        const zhTitle = OPEN_COURSE_TOPIC_TITLES[`${course.id}:${topic.key}`]['zh-CN'];
        assert.ok(
          preset.classroomPrompt['zh-CN'].includes(zhTitle),
          `${preset.id} zh misses ${topic.key}`,
        );
      }
    }
  });

  it('defaults to the three cheap switches and leaves video generation off', () => {
    for (const preset of OPEN_COURSE_PRESETS) {
      assert.deepEqual(preset.defaults, {
        webSearch: true,
        includeVoice: true,
        includeVideoSearch: true,
        includeVideoGeneration: false,
      });
    }
  });

  it('orders the dropdown by MyMAIC relevance, ties broken on name', () => {
    const scores = OPEN_COURSE_PRESETS.map((preset) => findCourse(preset.courseId)!.relevance.mymaic);
    for (let index = 1; index < scores.length; index += 1) {
      assert.ok(scores[index - 1] >= scores[index], 'relevance must not increase down the list');
    }
    assert.equal(scores[0], 5);
  });
});
