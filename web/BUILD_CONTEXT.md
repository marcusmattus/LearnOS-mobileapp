# LearnOS — Build Context

> **Don't adapt the learner to the lesson. Adapt the lesson to the learner.**
> Tagline: **ADAPT · UNDERSTAND · GROW**

Single source of context for anyone (human or agent) building on LearnOS. Read this before touching code, design or copy.

---

## 1. What LearnOS is

An adaptive learning operating system. It builds a dynamic model of how a learner is *currently responding* to different teaching approaches, analyses learning material into a knowledge graph, and changes the teaching method based on demonstrated understanding.

Core loop: **LEARN → MEASURE → ADAPT → PRACTICE → TEACH BACK → MEASURE AGAIN → ADAPT**

It is not a chatbot. It keeps state about the learner, chooses the *method* (not just the words), and only raises mastery on demonstrated understanding.

Brand story: LearnOS understands how you learn, what you need, and how to help you grow, in your way.
Mission: make personalised, accessible education available to everyone through intelligent adaptation and human-centred AI.

| Pillar | Promise | Colour |
|---|---|---|
| Understand | We analyse how you learn. | Violet `#7C5CFF` |
| Adapt | We adapt every lesson to you. | Blue `#3D8BFF` |
| Grow | We help you build real understanding. | Green `#47D79E` |

Brand values: **Human-centred** (empathy, inclusion, trust) · **Adaptive** (every learner is unique) · **Intelligent** (AI that understands, reasons and improves) · **Empowering** (confidence and lifelong curiosity).

---

## 2. Surfaces

| Surface | Location | Stack | Status |
|---|---|---|---|
| Mobile app | `LearnOS-mobileapp/` (root) | Expo 57 / React Native, Firebase Auth, Anthropic scan API in `server/` | 19 screens, scan → concepts → map → lesson → teach-back |
| Web prototype (hackathon) | `LearnOS-mobileapp/web/` | React 19 + Vite + Tailwind 4, Express + TS, Google GenAI SDK | Full adaptive loop, demo mode, teacher mode |
| Web repo | github.com/marcusmattus/LearnOS | — | Separate, referenced by the mobile README |

Hackathon target: **UK AI Agents Lab — Best Hybrid AI & Human-Centric Utility**. Gemini 3.7 Flash (cloud) + Gemma 4 (local).

The web server also exposes `/api/local/status` and `/api/local/classify` so the Expo app can use the same Gemma learner-state layer (set `CORS_ORIGINS`).

---

## 3. Design system

Source: the brand board (`public/brand/brand-board.png`) and the mobile flow board (`public/brand/mobile-flow.png`). Mobile tokens live in `src/theme.ts`; web tokens in `web/src/index.css`. **Keep the two in sync.**

### Colour

| Token | Hex | Use |
|---|---|---|
| Violet (primary) | `#7C5CFF` | Primary actions, current strategy, focus |
| Blue | `#3D8BFF` | Adapt, gradient midpoint |
| Teal | `#00D4C8` | Gradient end, support route on map |
| Green | `#47D79E` | Mastery, success, "Grow", local/private data |
| Amber | `#FFC857` | Attention, current focus, misconceptions |
| Background | `#0B0B12` | App ground |
| Surface | `#151522` | Cards |
| Deep indigo | `#17152B` | Diagram wells, inset panels |
| Text | `#F5F5F7` | Primary text |
| Muted | `#8D8DA3` | Secondary text |

Colour communicates **state** (progress, mastery, attention, success, adaptation), never decoration alone. Every meter also prints its number.

Brand gradient (wordmark "OS", hero accent, knowledge-graph root): `linear-gradient(90deg, #7C5CFF 0%, #3D8BFF 50%, #00D4C8 100%)`.

Route colours in the product: **Gemini / cloud = violet**, **Gemma / local = green**, engine = neutral.

Light mode and high-contrast variants are defined in `web/src/index.css`.

### Type

**Poppins** — Bold / SemiBold / Medium / Regular. Headings SemiBold with −0.025em tracking. **JetBrains Mono** for traces, model IDs and figures in the debug panel. Eyebrows: 0.72rem, 0.14em tracking, uppercase, muted.

### Shape and surface

Cards 20px radius, 1px hairline border (`rgba(255,255,255,0.09)`). Buttons 12px radius. Pills fully rounded. Glass header (blur 14px). One soft violet radial glow at the top of each page. Motion: 0.45s rise-in, progress bars ease over 0.8s; everything honours reduced motion.

### Avoid

Generic chatbot UI, corporate dashboards, excessive neon, clutter, fake AI gimmicks.

---

## 4. Logo

**The mark:** a seed (circle) above two mirrored pairs of leaves, a sprout that is also a person with open arms. Left leaves run violet → blue, right leaves blue → green, seed violet → light violet.

Geometry (64×64 viewBox, identical in web `Logo` and mobile `LogoMark`):

```svg
<circle cx="32" cy="12" r="8.5"/>                                   <!-- seed -->
<path d="M32 45C32 33 24 24 12 22C12 34 20 43 32 45Z"/>              <!-- upper left  -->
<path d="M32 45C32 33 40 24 52 22C52 34 44 43 32 45Z"/>              <!-- upper right -->
<path d="M32 60C32 48 24 39 12 37C12 49 20 58 32 60Z"/>              <!-- lower left  -->
<path d="M32 60C32 48 40 39 52 37C52 49 44 58 32 60Z"/>              <!-- lower right -->
```

**Wordmark:** "Learn" in text colour + "OS" in the brand gradient, Poppins SemiBold. Optional tagline beneath: `ADAPT · UNDERSTAND · GROW`, Medium, 0.28em tracking, muted.

| Variant | File | When |
|---|---|---|
| Full-colour mark | `web/public/brand/learnos-mark.svg` | Default, on dark or light |
| Mono mark | `web/public/brand/learnos-mark-mono.svg` | Single-colour contexts, watermarks |
| App icon | `web/public/brand/learnos-app-icon.svg` | Dark tile, 28/128 radius |
| Favicon | `web/public/logo.svg` | Browser tab |
| Components | `web/src/components/ui.tsx` → `Logo`, `Wordmark` · `src/components/Logo.tsx` → `LogoMark`, `LogoLockup` | In-app |

Rules: keep clear space of one seed-diameter around the mark; don't recolour individual leaves, rotate, outline or add effects; in high-contrast mode the gradient "OS" falls back to solid violet.

---

## 5. Architecture (web prototype)

```
                    LEARNOS
                       |
              Learning Intelligence Engine        server/engine/learningEngine.ts
                       |
          ┌────────────┴────────────┐
       GEMMA 4                 GEMINI 3.7 FLASH
       LOCAL                    CLOUD
  server/services/gemma/   server/services/gemini/
          └────────────┬────────────┘
               ADAPTIVE AGENT                    Gemini function calling over engine/tools.ts
          ┌────────────┼────────────┐
       Explain      Practice     Teach Back
                       |
                 LEARNER SIGNAL → PROFILE UPDATE ↺
```

Per learner event: MEASURE (local for closed answers, Gemini for free text) → CLASSIFY (Gemma, on device) → DIAGNOSE (Gemini, only when Gemma flags it) → UPDATE mastery + profile (local) → DECIDE allowed strategies (local policy) → PLAN (Gemini picks tool; local planner offline).

- 12 strategies, each with a required lesson shape (`engine/strategies.ts`). "Teach me another way" never repeats an approach until all have been tried.
- Profile = 8 response dimensions updated by EMA; never a "learning style".
- Every model output is JSON-schema constrained and re-validated with Zod.
- Fallback chain: Gemini → Gemma (Ollama) → stored teaching kit + local rules. Every piece of content is labelled with what produced it; nothing claims Gemma ran when it didn't.
- Persistence: JSON file behind a `Repository` interface (swap for PostgreSQL in one class).

---

## 6. Language rules

Say: *observed learning response · current learning preference · adaptive learning signal · current mastery estimate*.
Never say: learning style, diagnosis, or anything medical or psychological. British English. Warm, direct, no emoji.

---

## 7. Run it

```bash
cd web && npm install && cp .env.example .env   # add GEMINI_API_KEY
ollama pull gemma4 && ollama serve              # optional: real local Gemma
npm run dev                                      # http://localhost:5173
npm run reset                                    # wipe local demo data
npm test && npm run test:integration
```

Demo Mode works with no keys at all (cached analysis, stored teaching kits, local rules), and every fallback is labelled on screen.
