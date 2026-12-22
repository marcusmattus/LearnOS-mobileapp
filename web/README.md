# LearnOS

<img src="public/brand/learnos-mark.svg" width="56" alt="LearnOS mark" />

**The adaptive learning operating system: it models how you are responding to different ways of being taught, and changes the teaching method until it works.**

> Don't adapt the learner to the lesson. Adapt the lesson to the learner.

Built for the **UK AI Agents Lab Hackathon**, track **Best Hybrid AI & Human-Centric Utility**. Design, brand and logo usage: see [`BUILD_CONTEXT.md`](BUILD_CONTEXT.md).

## Problem

Education gives everyone the same lesson, even though people understand differently. AI tutors mostly make that worse in a new way: a chat window that rewords the same explanation when you say you're lost.

## Solution

LearnOS keeps a live **Learning Profile** of how you respond to visual explanations, examples, practice, conversation, written explanation, retrieval, teach-back and abstraction. It reads your material into a **knowledge graph**, then an **Adaptive Learning Agent** chooses *how* to teach each concept, measures what happened, and adapts.

## Core innovation

The loop **LEARN → MEASURE → ADAPT → PRACTICE → TEACH BACK → MEASURE AGAIN → ADAPT**, split across two models:

- **Gemini 3.7 Flash (cloud)** for multimodal material analysis, knowledge-graph extraction, lesson generation, teach-back evaluation, misconception analysis and agent tool selection.
- **Gemma 4 (local)** for learner-state classification and offline teaching, so the private parts of the learner model stay on the device.

Same content, different human, different lesson:

| Learner | Pathway LearnOS chooses |
|---|---|
| A — responds to precise text | Technical explanation → worked example → challenge |
| B — responds to pictures and examples | Visual explanation → analogy → interactive example |
| C — responds to dialogue | Guided questions → conversation → teach-back |

## Features

Onboarding with learning-preference experiments (never a "learning style") · topic, text, PDF, image and URL input · knowledge graph with mastery, confidence, prerequisites, evidence and next action per concept · lesson canvas with **I understand / I'm confused / Teach me another way / Practice** · 12 teaching strategies with distinct shapes (diagram, analogy, ordering task, comparison, teach-back…) · **Teach it back** by typing or voice, evaluated into right / needs work / misconceptions · live agent activity feed · observability panel (model, task, latency, strategy, reason, mastery delta) · Demo Mode · teacher mode with three-learner preview · architecture page · light/dark, high contrast, text size, reduced motion, read-aloud, keyboard navigation · profile deletion.

## Architecture

```
server/
  index.ts                     API routes, SSE trace stream, validation, error handling
  engine/learningEngine.ts     Learning Intelligence Engine (hybrid control plane)
  engine/strategies.ts         adaptation policy (pure, unit-tested)
  engine/profile.ts            profile + mastery updates
  engine/tools.ts              agent tools
  engine/kitLessons.ts         offline lessons from stored teaching kits
  services/gemini/             geminiClient, contentAnalyzer, knowledgeExtractor, lessonGenerator,
                               teachBackEvaluator, misconceptionDetector, adaptiveReasoner, teacherPack
  services/gemma/              provider interface, Ollama provider, rules fallback
  services/schemas.ts          every model output schema (Zod → JSON Schema)
  store.ts                     Repository interface + JSON file implementation
shared/types.ts                data model
src/                           React client
```

### Agent workflow

Each learner event: **measure** the answer (locally for closed questions, Gemini for free text) → **classify** learner state (Gemma) → **diagnose** a misconception with Gemini only when Gemma flags one → **update** mastery and profile → the local policy decides which strategies fit the moment → **Gemini function calling** picks among `generate_lesson`, `generate_visual_explanation`, `create_practice`, `create_quiz`, `get_learning_profile`, `select_learning_strategy`, `recommend_next_concept`. Offline, a local planner runs the same tools.

### Gemini integration

`@google/genai`, server-side only. Structured output with `responseJsonSchema`, re-validated with Zod on return. Model fallback chain if the primary id is rejected, 45 s timeout, 20 s back-off after a failure.

### Gemma integration

`LocalModelProvider` interface; the shipped provider calls **Ollama** (`ollama pull gemma4`). If it isn't running, deterministic local rules take over and are labelled *Local rules, not a model* everywhere. LearnOS never claims Gemma ran when it didn't.

### Local and private data

The learner profile, mastery estimates and event history are stored on the machine running LearnOS. Gemini receives the material you add, answers it is asked to evaluate, and response estimates as percentages; never your name. Profiles can be deleted from the Profile page.

## Setup

```bash
npm install
cp .env.example .env        # set GEMINI_API_KEY (https://aistudio.google.com/apikey)
ollama pull gemma4 && ollama serve   # optional, for real local Gemma
npm run dev                 # web on :5173, API on :8787
```

| Variable | Purpose |
|---|---|
| `GEMINI_API_KEY` | Cloud intelligence. Without it, Demo Mode still works offline. |
| `GEMINI_MODEL` | Default `gemini-3.7-flash` |
| `GEMINI_FALLBACK_MODELS` | Tried if the primary id is rejected |
| `GEMMA_BASE_URL`, `GEMMA_MODEL` | Ollama endpoint and model |
| `CORS_ORIGINS` | Allow the Expo app to call the API |

Production: `npm run build && npm start` serves the client and API on one port.

Tests: `npm test` (adaptation policy) and `npm run test:integration` (whole loop over HTTP through the real Gemini SDK path, against a mock API: fallback, function calling, misconception detection, teach-back, mid-session outage, bad input).

`npm run reset` wipes local learner data.

## Demo Mode

Press **Start demo**. A sample learner (Visual 91%, Examples 82%, Practice 79%, Conversation 72%) studies *Understanding Blockchain*. A coach bar walks the judge through: adaptive lesson → answer wrong on purpose → LearnOS detects it and switches → **Teach me another way** → practice → teach-back → updated mastery and profile. The demo pins the first two steps so it is repeatable, labels seeded progress, and works with no API keys. **Reset demo** in the banner starts it fresh.

## Roadmap

Spaced retrieval scheduling · Gemma on device in the Expo app · PostgreSQL + auth · classroom dashboards for teacher mode · richer interactive simulations per concept.

## License

MIT — see [LICENSE](LICENSE).
