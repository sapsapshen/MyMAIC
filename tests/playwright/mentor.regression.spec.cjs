const { createRequire } = require('module');
const path = require('path');

const playwrightNodeModulesRoot = process.env.PLAYWRIGHT_NODE_MODULES;

if (!playwrightNodeModulesRoot) {
  throw new Error('PLAYWRIGHT_NODE_MODULES is required to run the mentor regression spec.');
}

const playwrightRequire = createRequire(path.join(playwrightNodeModulesRoot, '@playwright', 'test', 'package.json'));
const { expect, test } = playwrightRequire('@playwright/test');

const learnerId = 'learner-playwright';
const knowledgeQuestion = 'What evidence matters most when deciding whether an AI tutor should challenge rather than answer?';
const knowledgeReply = 'Evidence matters only if the learner must defend a judgment under real stakeholder constraints.';
const socraticQuestion = 'All AI tutors should just give answers.';
const socraticReply = 'What assumption in that claim breaks once the learner has to justify an answer with evidence, trade-offs, and responsibility?';
const secondSessionQuestion = 'In a new session, ask me something different.';
const secondSessionReply = 'Which assumption from your first session are you now willing to revise, and why?';
const cowriterMarkdown = [
  '# Mentor Summary',
  '',
  '## Core claim',
  '- Learners should defend judgments with evidence and trade-offs.',
].join('\n');
const editedCowriterMarkdown = [
  '# Mentor Summary',
  '',
  '## Core claim',
  '- Learners should defend judgments with evidence and trade-offs.',
  '- Add a next-step prompt that keeps the learner reasoning.',
].join('\n');

const navigatorArtifacts = {
  debatePlan: {
    title: 'Async stakeholder debate',
    scenario: 'A program director must decide whether to adopt an AI workflow across a stretched adult-learning support team.',
    professionalContext: 'Learners are judged on professional judgment, not just recall.',
    learnerOutcome: 'Students must defend a role-based recommendation with evidence and trade-off awareness.',
    roles: [
      {
        id: 'role-1',
        name: 'Program director',
        stance: 'Argue for the operational choice you would actually make this week.',
        professionalLens: 'Operations',
        mustDefend: 'Defend a practical rollout decision.',
        mustChallenge: 'Challenge the hidden cost another stakeholder is ignoring.',
        deliverable: 'Write an async memo and one rebuttal.',
      },
      {
        id: 'role-2',
        name: 'Student success coach',
        stance: 'Keep the learner’s agency visible inside the workflow.',
        professionalLens: 'Learner outcomes',
        mustDefend: 'Defend the conditions under which AI support helps learners reason.',
        mustChallenge: 'Challenge any plan that treats direct answers as mastery.',
        deliverable: 'Post a learner-impact memo.',
      },
    ],
    rounds: [
      {
        id: 'round-1',
        title: 'Define the tension',
        objective: 'Name the real decision tension before proposing a fix.',
        studentPrompt: 'State your role, success metric, and non-negotiable risk.',
        aiChallengePrompt: 'Which assumption would collapse first if learner agency mattered more than speed?',
        deliverable: 'Initial position memo',
      },
      {
        id: 'round-2',
        title: 'Challenge the trade-off',
        objective: 'Expose whose burden the decision shifts.',
        studentPrompt: 'Reply to another role with one rebuttal and one concession condition.',
        aiChallengePrompt: 'Whose cost have you silently transferred?',
        deliverable: 'Async rebuttal',
      },
    ],
    rubric: [
      'Uses evidence instead of unsupported opinion',
      'Names stakeholder trade-offs explicitly',
      'Revises assumptions when the evidence changes',
    ],
    asyncCadence: [
      'Round 1: independent memo',
      'Round 2: async rebuttal',
      'Round 3: decision brief',
    ],
  },
  conceptMap: {
    focusQuestion: 'How should the concept map change tomorrow’s professional decision?',
    nodes: [
      { id: 'node-1', label: 'Learner agency', kind: 'concept', summary: 'Challenge prompts preserve active reasoning.' },
      { id: 'node-2', label: 'Stakeholder risk', kind: 'stakeholder', summary: 'Different roles absorb different costs.' },
      { id: 'node-3', label: 'Decision evidence', kind: 'evidence', summary: 'Operational evidence must connect to judgment quality.' },
      { id: 'node-4', label: 'Time constraint', kind: 'constraint', summary: 'Speed pressure can erase reflective reasoning.' },
      { id: 'node-5', label: 'Professional action', kind: 'decision', summary: 'Adopt a workflow that still forces evidence-backed justification.' },
    ],
    edges: [
      {
        source: 'node-1',
        target: 'node-3',
        label: 'demands',
        whyItMatters: 'Claims about learning quality need evidence, not intuition.',
      },
      {
        source: 'node-4',
        target: 'node-5',
        label: 'constrains',
        whyItMatters: 'A good decision must still survive operational pressure.',
      },
    ],
    inquiryMoves: [
      'Which hidden assumption links learner agency to the final decision?',
      'Which stakeholder is missing from this map?',
    ],
    challengeQuestion: 'If this concept map is right, what should the team do differently tomorrow morning?',
  },
};

function defaultMessages() {
  const now = Date.now();
  return [
    {
      id: 'seed-teacher',
      role: 'teacher',
      text: 'This class compares direct answers with guided inquiry in adult learning.',
      timestamp: now - 2000,
    },
    {
      id: 'seed-student',
      role: 'student',
      text: 'I want to understand how evidence and trade-offs affect tutor design.',
      timestamp: now - 1000,
    },
  ];
}

function createMockApi() {
  let nextSessionId = 1;
  const sessions = [];

  const findSession = (sessionId) => sessions.find((item) => item.sessionId === sessionId);

  const upsertSession = (session) => {
    const existingIndex = sessions.findIndex((item) => item.sessionId === session.sessionId);
    if (existingIndex >= 0) {
      sessions.splice(existingIndex, 1);
    }
    sessions.unshift(session);
  };

  const json = (payload, status = 200) => ({
    status,
    contentType: 'application/json',
    body: JSON.stringify({ requestId: `req_${Date.now()}`, ...payload }),
  });

  return async function handle(route) {
    const request = route.request();
    const url = new URL(request.url());

    if (request.method() === 'GET') {
      const sessionId = url.searchParams.get('sessionId');
      const requestedLearnerId = url.searchParams.get('learnerId');

      if (sessionId) {
        const session = findSession(sessionId);
        if (!session) {
          await route.fulfill(json({ error: 'Session not found' }, 404));
          return;
        }

        await route.fulfill(json({ session }));
        return;
      }

      if (requestedLearnerId) {
        await route.fulfill(json({ sessions: sessions.filter((item) => item.learnerId === requestedLearnerId) }));
        return;
      }

      await route.fulfill(json({ capabilities: [] }));
      return;
    }

    const body = request.postDataJSON();
    const action = body.action;

    if (action === 'create-session') {
      const now = Date.now();
      const session = {
        sessionId: `session-${nextSessionId++}`,
        learnerId: String(body.learnerId),
        linkedClassroomId: typeof body.linkedClassroomId === 'string' ? body.linkedClassroomId : undefined,
        createdAt: now,
        updatedAt: now,
        messages: Array.isArray(body.initialMessages) && body.initialMessages.length > 0
          ? body.initialMessages
          : defaultMessages(),
        activeCapabilities: Array.isArray(body.initialCapabilities) ? body.initialCapabilities : ['post-class-qna'],
      };
      upsertSession(session);
      await route.fulfill(json({ session }, 201));
      return;
    }

    if (action === 'send-message') {
      const session = findSession(String(body.sessionId));
      if (!session) {
        await route.fulfill(json({ error: 'Session not found' }, 404));
        return;
      }

      const message = String(body.message || '');
      const capability = String(body.capability || 'post-class-qna');
      const now = Date.now();
      const reply = capability === 'deep-research'
        ? knowledgeReply
        : capability === 'socratic-dialogue'
          ? (message === secondSessionQuestion ? secondSessionReply : socraticReply)
          : 'Continue the mentor dialogue from the current evidence.';

      session.messages.push(
        {
          id: `message-${now}`,
          role: 'user',
          text: message,
          timestamp: now,
          metadata: { capability },
        },
        {
          id: `message-${now + 1}`,
          role: 'tutor',
          text: reply,
          timestamp: now + 1,
          metadata: { capability },
        },
      );
      session.updatedAt = now + 1;
      session.activeCapabilities = [capability, ...session.activeCapabilities.filter((item) => item !== capability)];
      upsertSession(session);

      await route.fulfill(json({ reply }));
      return;
    }

    if (action === 'generate-student-navigator') {
      const contextDigest = String(body.contextDigest || '');
      if (!contextDigest.includes(knowledgeReply)) {
        await route.fulfill(json({ error: 'Navigator context must include the prior knowledge answer.' }, 400));
        return;
      }

      await route.fulfill(json({ artifacts: navigatorArtifacts }));
      return;
    }

    if (action === 'generate-cowriter-draft') {
      await route.fulfill(json({ markdown: cowriterMarkdown }));
      return;
    }

    if (action === 'polish-cowriter-draft') {
      await route.fulfill(json({ markdown: String(body.draft || '') }));
      return;
    }

    await route.fulfill(json({ error: `Unhandled tutor action: ${String(action)}` }, 400));
  };
}

async function bindLearner(page) {
  const learnerInput = page.getByTestId('mentor-learner-input');

  if (await learnerInput.count() === 0) {
    const bodyText = await page.locator('body').innerText();
    throw new Error(`mentor-learner-input not found. url=${page.url()} body=${bodyText.slice(0, 800)}`);
  }

  await learnerInput.fill(learnerId);
  await learnerInput.press('Enter');
  await expect(learnerInput).toHaveValue(learnerId);
}

test('locks the /mentor acceptance checklist into one deterministic regression', async ({ page }) => {
  await page.route('**/api/tutor**', createMockApi());
  await page.route('**/api/classroom/**', async (route) => {
    await route.fulfill({
      status: 404,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'Classroom not found in mentor regression test.' }),
    });
  });

  await page.goto('/mentor');
  await bindLearner(page);

  await page.getByTestId('mentor-workspace-knowledge').click();
  await page.getByTestId('mentor-knowledge-question').fill(knowledgeQuestion);
  await page.getByTestId('mentor-knowledge-ask').click();
  await expect(page.getByTestId('mentor-knowledge-answer')).toContainText(knowledgeReply);

  await page.getByTestId('mentor-workspace-navigator').click();
  await page.getByTestId('mentor-navigator-question').fill(socraticQuestion);
  await page.getByTestId('mentor-navigator-ask').click();
  await expect(page.getByTestId('mentor-navigator-response')).toContainText(socraticReply);
  await expect(page.getByTestId('mentor-navigator-response')).toContainText('?');

  await page.getByTestId('mentor-navigator-scenario').fill(navigatorArtifacts.debatePlan.scenario);
  await page.getByTestId('mentor-navigator-goal').fill(navigatorArtifacts.debatePlan.learnerOutcome);
  await page.getByTestId('mentor-navigator-roles').fill('Program director, Student success coach');
  await page.getByTestId('mentor-navigator-generate').click();
  await expect(page.getByTestId('mentor-navigator-debate')).toContainText(navigatorArtifacts.debatePlan.title);
  await expect(page.getByTestId('mentor-navigator-concept-map')).toContainText(navigatorArtifacts.conceptMap.focusQuestion);

  await page.getByTestId('mentor-navigator-inquiry-action-0').click();
  await expect(page.getByTestId('mentor-navigator-question')).toHaveValue(navigatorArtifacts.conceptMap.inquiryMoves[0]);
  await page.getByTestId('mentor-navigator-challenge-action').click();
  await expect(page.getByTestId('mentor-navigator-question')).toHaveValue(navigatorArtifacts.conceptMap.challengeQuestion);

  await page.getByTestId('mentor-workspace-cowriter').click();
  await page.getByTestId('mentor-cowriter-generate').click();
  await expect(page.getByTestId('mentor-cowriter-editor')).toHaveValue(cowriterMarkdown);
  await page.getByTestId('mentor-cowriter-editor').fill(editedCowriterMarkdown);
  await page.getByTestId('mentor-cowriter-preview-toggle').click();
  await expect(page.getByTestId('mentor-cowriter-preview')).toContainText('Add a next-step prompt that keeps the learner reasoning.');

  await page.reload();
  await page.getByTestId('mentor-workspace-navigator').click();
  await expect(page.getByTestId('mentor-navigator-scenario')).toHaveValue(navigatorArtifacts.debatePlan.scenario);
  await expect(page.getByTestId('mentor-navigator-goal')).toHaveValue(navigatorArtifacts.debatePlan.learnerOutcome);
  await expect(page.getByTestId('mentor-navigator-roles')).toHaveValue('Program director, Student success coach');
  await expect(page.getByTestId('mentor-navigator-question')).toHaveValue(navigatorArtifacts.conceptMap.challengeQuestion);
  await expect(page.getByTestId('mentor-navigator-response')).toContainText(socraticReply);
  await expect(page.getByTestId('mentor-navigator-debate')).toContainText(navigatorArtifacts.debatePlan.title);
  await expect(page.getByTestId('mentor-navigator-concept-map')).toContainText(navigatorArtifacts.conceptMap.focusQuestion);

  await page.getByTestId('mentor-workspace-cowriter').click();
  await expect(page.getByTestId('mentor-cowriter-preview')).toContainText('Add a next-step prompt that keeps the learner reasoning.');
  await page.getByTestId('mentor-cowriter-preview-toggle').click();
  await expect(page.getByTestId('mentor-cowriter-editor')).toHaveValue(editedCowriterMarkdown);

  await page.getByTestId('mentor-new-chat').click();
  await page.getByTestId('mentor-workspace-navigator').click();
  await page.getByTestId('mentor-navigator-question').fill(secondSessionQuestion);
  await page.getByTestId('mentor-navigator-ask').click();
  await expect(page.getByTestId('mentor-navigator-response')).toContainText(secondSessionReply);

  await page.getByTestId('mentor-workspace-memory').click();
  await expect(page.getByTestId('mentor-session-button-session-1')).toBeVisible();
  await expect(page.getByTestId('mentor-session-button-session-2')).toBeVisible();

  await page.getByTestId('mentor-session-button-session-1').click();
  await page.getByTestId('mentor-workspace-navigator').click();
  await expect(page.getByTestId('mentor-navigator-question')).toHaveValue(navigatorArtifacts.conceptMap.challengeQuestion);
  await expect(page.getByTestId('mentor-navigator-response')).toContainText(socraticReply);

  await page.getByTestId('mentor-workspace-memory').click();
  await page.getByTestId('mentor-session-button-session-2').click();
  await page.getByTestId('mentor-workspace-navigator').click();
  await expect(page.getByTestId('mentor-navigator-question')).toHaveValue(secondSessionQuestion);
  await expect(page.getByTestId('mentor-navigator-response')).toContainText(secondSessionReply);
});