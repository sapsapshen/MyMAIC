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

// Capabilities are self-registered within their own modules
// (content-pipeline.ts and capabilities/curriculum-design.ts register on load)
