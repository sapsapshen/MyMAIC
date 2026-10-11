-- 004_content_translations.sql
--
-- 用户内容的翻译缓存。
--
-- 背景：界面文案在 src/lib/companion/copy.ts 与 src/lib/learning-path/labels.ts
-- 里三语齐全，但 learning_subjects.name / curriculum_nodes.title /
-- misconceptions.topic 是**用户内容**——由课堂生成写库，只留下生成时的语言。
-- 在 en-US / es-ES 页面直接渲染就会出现中英夹杂，所以这些内容也要翻译。
--
-- 为什么落库而不只在内存缓存：
--   1. 翻译要花模型调用，进程重启后不该重翻；
--   2. 同一份课堂内容会被多个学习者读到，缓存应当共享。
--
-- 约定（承 002 / 003）：
--   * 表里不存外键。源内容被重写后 source_hash 随之变化，旧译文自然失配、
--     不再参与命中，无需级联删除，也就不可能因为删课堂而误删译文。
--   * 主键 (target_language, source_hash)：同一段中文对同一目标语言只存一条。
--   * 不存 zh-CN —— 源内容即中文，翻译成中文是恒等变换。
--
-- 幂等：全部 IF NOT EXISTS，可重复执行。

CREATE TABLE IF NOT EXISTS content_translations (
  target_language TEXT NOT NULL,        -- 'en-US' / 'es-ES'
  source_hash     TEXT NOT NULL,        -- sha256(source_text) 的前 32 位十六进制
  source_text     TEXT NOT NULL,        -- 保留原文，便于人工核对译文
  target_text     TEXT NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (target_language, source_hash)
);

CREATE INDEX IF NOT EXISTS idx_content_translations_language
  ON content_translations(target_language);
