/**
 * Server Bootstrap — Phase 0
 *
 * This module is imported once when the server runtime starts.
 * It triggers side-effect registration of all Tools and Capabilities.
 *
 * Import from api-utils.ts (which is loaded by every API route)
 * to guarantee registration before any request is handled.
 */

import './tools';
import './capabilities/curriculum-design';
import { ensureCompanionStarted } from './companion/heartbeat';

// Capabilities are self-registered within their own modules
// (content-pipeline.ts and capabilities/curriculum-design.ts register on load)

// Study-Mate 学习伴侣 Agent：常驻循环。构建期（NEXT_PHASE=phase-production-build）
// 或 COMPANION_HEARTBEAT_DISABLED=1 时自动跳过，不会挂住 next build。
ensureCompanionStarted();
