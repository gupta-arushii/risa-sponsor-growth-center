# CampusFest Sponsor Growth Center

**RISA Labs · Associate Product Manager (Growth) assignment · Challenge B: Sponsorship Growth**
Submitted by **Arushi Gupta**

> Goal: maximise the **sponsorship cash collected before the festival**.
> Deliverables: a 3-slide strategy PDF, this working product (dashboard + campaign/task management + embedded AI copilot), and this README.

- **Live app:** https://risa-sponsor-growth-center-theta.vercel.app (public; no login)
- **Stack:** Next.js 15 (React 19, TypeScript) on Vercel · Postgres on Neon (added from Vercel Storage) · Google Gemini API (function calling) · Recharts · Tailwind CSS
- **Data:** the provided `Sponsor Dataset.xlsx` (synthetic CampusFest 2025, 15 Jan – 20 Apr 2025), loaded unchanged on first run. A **Reset** button restores it at any time.

---

## 1. Decisions in one page

| Decision | Choice | Why (short) |
|---|---|---|
| Challenge | **B – Sponsorship** | RISA grows by landing institutions and partners: few high-value accounts, several decision makers, long cycles, signed ≠ cash. Challenge B is the same motion. The dataset is effectively a sales CRM (brands → contacts → interactions → qualification → opportunities → history → activations). |
| City | **Bengaluru** | Largest sponsor pool: 3,810 active funded startups (≈2× Mumbai's 1,982) and 57 unicorns, 44% of India's 131 (Bengaluru Innovation Report 2026). Largest student audience: Bengaluru Urban has the most colleges of any Indian district, 1,148 (AISHE 2023-24). Sponsors pay to reach students, and decision makers are a meeting away. |
| North-star metric | **Cash received before the fest** | Not "confirmed value": the dataset says confirmed value is not proof of bank receipt, and in-kind value never becomes cash. |
| Base target (next edition) | **₹28.1L cash collected** (44 deals, ₹39.4L signed) | 2025 conversion rates with haircuts, more warm sourcing, payment terms. 2025 had ₹20.0L confirmed cash and no receipt data. |
| Stretch target | **₹61.1L cash collected** (69 deals, ₹71.4L signed) | 2.5× warm sourcing, upsell, one title sponsor, 90% collection. Still below flagship fests' ₹1 crore+ sponsorship. |
| Double down on | Warm-intro engine + renewals + fixed packages with cash-first terms | In 2025, warm channels produced **100% of confirmed value from 13% of attempts**. |
| Stop / avoid | Cold email blasts, custom pricing, in-kind-only deals | Cold channels: **322 attempts → 0 confirmed** (one deal was confirmed, then withdrawn), 6 lost, 26 stalled. |

---

## 2. What the 2025 data says (all numbers reproducible in the app)

Data handling (from the dataset's own "Read me" and "Field guide"):
- **Import-retry duplicates removed** by stable ID: 3 interaction rows, 1 qualification row, 2 opportunity-history rows.
- **Point-in-time snapshots:** an as-of date means the end of that day in India time. For each brand or opportunity, the latest version on or before that moment is used, so later outcomes never leak into earlier dates.
- **Different populations are kept apart:** attempts ≠ contacts ≠ brands ≠ qualified brands ≠ confirmed partnerships. A positive reply is not qualification. Campaign attribution is observational. Activations are associations, not uplift. Confirmed value is not cash.

Key facts (end of history, 20 Apr 2025):

| Metric | Value |
|---|---|
| Brands researched / reached | 180 / 180 |
| Brands that replied / replied positively / held a meeting | 109 / 74 / 60 |
| Qualified brands (latest status) | 60 (goal 55: **met**) |
| Opportunities / reached proposal / confirmed | 58 / 46 / **24** (goal 28: **4 short**) |
| Confirmed value | ₹22.4L = **₹20.0L cash** (20 deals) + ₹2.4L in-kind (4 deals) |
| Average / median confirmed deal | ₹93,333 / ₹92,500 (range ₹35k – ₹2.0L) |
| Lost / withdrawn | 7 / 1 |
| Open at fest start | 26 deals, ₹14.4L proposed. Every one was idle for 12+ days (25 of them for 14+ days). |
| Cash receipts recorded | **none in the source data** |

Channel truth:

| Group | Campaigns | Attempts | Brands | Meeting brands | Proposals | Confirmed | Value |
|---|---|---|---|---|---|---|---|
| Warm | Warm Partner Introductions, Partner Interest Form, Creator Network Referrals | 48 (13%) | 44 | 36 | 25 | **24** | **₹22.4L** |
| Cold | Brand Discovery Email, Brand Leader LinkedIn, Past Conversation Revival | 322 (87%) | 141 | 24 | 21 | 0 (1 confirmed, later withdrawn) | ₹0 |

Other findings:
- **Speed:** confirmed deals took a median of **10 days** from opportunity creation to confirmation (min 5, max 13), or 16 days from the first touch. Anything idle for 14+ days is outside the normal cycle.
- **Bottlenecks by industry:** 7 Consumer-products deals stalled at *negotiating*, 6 Education at *proposal_sent*, 6 Food & beverage at *contacted*, 6 Mobility at *prospecting*. All 6 Media deals sourced by cold channels were **lost at ₹1.25L asks**, while Media's 4 confirmed deals averaged ₹71k.
- **Team load:** Kabir Shah logged 683 of 950 interactions (72%), mostly cold outreach, and owns no opportunities.
- **Targets:** the plan was raised on 15 Mar from 40 qualified / 20 confirmed to 55 / 28. On 14 Mar the team had 53 qualified and 17 confirmed, and it reached the fest with 24 (net +7; one earlier confirmation was withdrawn on 20 Mar).

---

## 3. Target model (Slide 1): how high can we aim?

Funnel per segment: **prospects → conversations (meeting) → proposals → signed → cash collected before the fest**.

`signed = prospects × meeting rate × proposal rate × sign rate`
`signed value = signed × average deal`
`cash collected = Σ signed value × cash share × pre-fest collection rate`

| Segment | Scenario | Prospects | Meeting | Proposal | Sign | Signed | Avg deal | Signed value |
|---|---|---|---|---|---|---|---|---|
| Renewals (2025 sponsors) | Base | 24 | 85% | 90% | 55% | 10.1 | ₹93,333 | ₹9.42L |
| | Stretch | 24 | 95% | 95% | 70% | 15.2 | ₹1,10,000 | ₹16.68L |
| Warm new (intros, creators, inbound) | Base | 88 | 75% | 60% | 75% | 29.7 | ₹93,333 | ₹27.72L |
| | Stretch | 110 | 80% | 65% | 80% | 45.8 | ₹1,00,000 | ₹45.76L |
| Revive 2025 stalled deals | Base | 26 | 50% | 80% | 40% | 4.2 | ₹55,385 | ₹2.30L |
| | Stretch | 26 | 60% | 85% | 50% | 6.6 | ₹60,000 | ₹3.98L |
| Title / anchor sponsor | Base | 0 | – | – | – | 0 | – | ₹0 |
| | Stretch | 8 | 50% | 50% | 50% | 1.0 | ₹5,00,000 | ₹5.00L |
| **Total** | **Base** | 138 | | 68.4 proposals | | **44.0** | | **₹39.45L** |
| | **Stretch** | 168 | | 94.2 proposals | | **68.6** | | **₹71.42L** |

| | Base | Stretch |
|---|---|---|
| Cash share of signed value | 89% (2025 fact) | 95% (in-kind only on top of cash) |
| Signed cash | ₹35.11L | ₹67.85L |
| Received before the fest | 80% | 90% (50% advance at signing, balance due T-7) |
| **Cash collected before the fest** | **₹28.09L** | **₹61.06L** |
| Capacity check (4 owners) | 68 proposals vs 80 slots (86%) | 94 vs 100 (94%) |

**Why believe it**
- The conversion rates come from 2025 warm-channel actuals (meeting 82%, proposal 69%, sign 96%), cut to 75% / 60% / 75% in the base case because quality drops as volume grows.
- Most of the uplift comes from moving effort, not adding it. Cold outreach took 87% of attempts and produced ₹0.
- The team can carry it. 2025 ran 46 proposals across 3 deal owners (~15 each); the base needs 17 per owner across 4 owners.
- **Sensitivity (base, ±10% on one input):** cash share and the collection rate each move the target by ±₹2.8L. Each warm-funnel input moves it by ±₹2.0L. Renewal inputs move it by ±₹0.7L. So the plan depends most on warm volume and collections, and both are tracked weekly (Slide 3).
- **Benchmarks** (old, order-of-magnitude only): Mood Indigo, IIT Bombay, drew more than ₹1 crore in corporate sponsorship (DNA India). Antaragni, IIT Kanpur, raised almost ₹1 crore through sponsorship. Bengaluru college fests had budgets of up to ₹30 lakh (DNA India). Rendezvous, IIT Delhi, earned about ₹20 lakh from its title sponsorship (Business Standard, 2008).

Every input is in the app's **Assumptions register**, labelled *Fact (2025 data)*, *Sourced benchmark* or *Assumption*. Editing an input recalculates the model and logs the change.

---

## 4. Five bets and the prioritization framework (Slide 2)

**Framework: Cash-ICE.** Score = Expected cash collected (₹L, base case) × Confidence (0–1, strength of evidence) ÷ Effort (team-weeks). Dependencies break ties: anything the other bets rely on comes first.

| Rank | Bet | Expected cash (base) | Confidence | Effort (team-wks) | Score | Budget | Timeline |
|---|---|---|---|---|---|---|---|
| 1 | **Fixed tiered packages + cash-first terms** (published tiers, category exclusivity, 50% advance, balance by T-7, in-kind only on top of cash) | +₹7.0L protected (collection 60%→80%) | 0.6 | 1.5 | 2.80 | ₹5k | Week 0–1 |
| 2 | **Renewal-first** with a proof-of-value report to all 24 sponsors, early-renewal price | ₹6.7L | 0.7 | 3 | 1.56 | ₹15k | Weeks 1–6 |
| 3 | **Warm-intro engine**: renewing sponsors + alumni + creators, ₹2k bounty per signed referral, weekly intro quota | ₹19.7L | 0.6 | 12 | 0.99 | ₹60k | Weeks 1–12 |
| 4 | **Revive the 26 stalled deals** with fixed packages and a deadline | ₹1.6L | 0.3 | 1.5 | 0.32 | ₹0 | Weeks 1–4 |
| 5 | **Title / anchor sponsor** (stretch only) | ₹4.3L | 0.2 | 4 | 0.22 | ₹25k | Weeks 1–8 |

Total budget ₹1.05L, about 3.7% of base cash. The cash and budget figures are planning assumptions. The "collection 60%→80%" counterfactual is an assumption.

**Double down:** bets 2 and 3 produce ₹26.4L of the ₹28.1L base. Bet 1 ships first because bets 2–5 depend on it.
**Deprioritize or reject:** cold email blasts (224 attempts, 0 confirmed, 7 opt-outs), email revival (44 attempts, 0 confirmed; folded into bet 4), custom high asks in Media (6 of 6 lost at ₹1.25L), and in-kind-only deals (₹2.4L of 2025 value that never became cash).
**Overlaps:** renewing sponsors are also the best source of intros, so each brand is counted in one segment only. Bet 1 changes the collection and cash-share multipliers that every other bet uses.

---

## 5. How we'll know it's working (Slide 3)

| Bet | Critical variable / risk | Early signal | Scale if | Change if | Stop if |
|---|---|---|---|---|---|
| Packages + terms | Sponsors refuse an advance | % of the first 10 proposals accepting 50% advance; days from signing to first payment | ≥70% accept → make it the default | 40–70% → 30% advance or 5% early-pay discount | <40% → standard terms + weekly invoice chase |
| Renewals | Budgets moved elsewhere | Renewal-meeting acceptance within 10 days of the report | ≥70% | 40–70% → escalate via alumni, re-tier | <40% by week 3 → move those hours to warm sourcing |
| Warm engine | Intro supply dries up | Warm brands sourced per week (target ≥7) and intro→meeting rate (2025: 82%) | ≥7/week and ≥75% → raise the bounty budget | 4–7/week → widen the ask (alumni chapters, sponsor CXOs) | <4/week for 2 weeks → cut the base target in the model |
| Revive | Same blockers as 2025 | Re-engagement meetings out of 26 by week 2 | ≥8 meetings and ≥2 signed by week 4 | 4–7 → cheaper tier | <4 by week 2 → drop |
| Title | Long approval cycles | Decision-maker meetings out of 8 pitched by week 4 | ≥1 negotiation by week 6 | — | None by week 6 → sell as 2 Platinum tiers |

Always-on guardrails in the product: deals idle for **14+ days** are flagged (2025 median cycle: 10 days). Campaigns are labelled **Scale** (3+ confirmed and win rate ≥60%), **Fix or stop** (30+ attempts and 0 confirmed) or **Too early** (<10 attempts and <3 deals). The target-pace tile shows the weekly confirmations needed against the actual pace. Cash shows recorded receipts against the estimate.

---

## 6. The product (Part 2: Growth Center)

| Brief requirement | Where in the app |
|---|---|
| **Measure:** full funnel, campaign KPIs, targets vs actuals, conversion, budgets, projected outcomes | **Measure** tab (north-star cash card, target progress, funnel, weekly trend vs goal), **Diagnose** campaign table (budget, return per ₹), forecast tile |
| **Diagnose:** winners, laggards, bottlenecks, drivers | **Diagnose**: health labels, warm vs cold comparison, win probability by stage, industry stage mix, team load. Rule-based insights with evidence. |
| **Decide:** prioritise, allocate, scale/change/stop | **Decide**: Scale / Change / Stop board with thresholds, ranked actions, a what-if simulator (mark deals won or lost, change the collection rate; nothing saved) |
| **Manage execution:** campaigns, tasks, owners, deadlines; changes update analytics | **Pipeline** (edit stage/value/owner, new opportunities, record payments), **Campaigns** (status, owner, budget, notes, new campaigns, log activity), **Tasks** (board), **Plan** (assumptions, targets), **Activity log** (every write, by whom) |
| **AI copilot** | Right-hand panel on every tab |

### The copilot
- **Grounded:** Gemini function calling over the live Postgres data, with 13 tools: overview, campaign performance, pipeline (filters), breakdowns, weekly trend, what-if, plan model, task list, **read-only SQL** (one SELECT, read-only transaction, 5 s timeout, blocked keywords, 200-row cap) and an exact **calculator**. The system prompt forbids numbers that did not come from a tool.
- **Point-in-time:** every answer states its as-of date. Users can ask about any date ("as of 15 March …").
- **Honest about limits:** the prompt and tool results carry the dataset's caveats. There are no receipts unless recorded, in-kind is not cash, budgets are assumptions, positive replies are not qualification, and activations are associations without uplift data. The attendee dataset is not loaded. When the data can't answer, the copilot says so and names the data that would be needed.
- **Execution with confirmation:** `propose_task`, `propose_opportunity_update` and `propose_campaign_update` only create proposal cards. Nothing is written until the user clicks **Confirm**. The write is then logged as `copilot (confirmed by user)` and the dashboards refresh.
- **Transparent:** each answer has a "Data used" drawer listing the tool calls and their arguments.

### One complete workflow (demo script)
1. Set **As of** to **15 Mar · target raised**. Measure shows 17 confirmed against the new goal of 28.
2. Ask: *"As of 15 March, how far were we from the revised target, and which deals could close the gap?"* The copilot pulls the overview and pipeline, names deals with their win probabilities, and separates evidence from assumptions.
3. Ask: *"Create a task for the owner of the largest stalled deal to make a rescue call by 18 March."* A proposal card appears. Click **Confirm**. The task appears in **Tasks**, and the **Activity log** shows `copilot (confirmed by user)`.
4. Follow up: *"How much cash have we actually collected?"* The copilot answers ₹0 recorded and gives the estimate clearly labelled.
5. Change data: in **Pipeline**, mark a negotiating deal as `partner_confirmed`. Measure and the forecast update. Ask the copilot again and it uses the new state. Earlier as-of dates are unchanged, because edits are stamped at the selected date and nothing leaks backwards.
6. Ask: *"Did Beardo's activation increase festival attendance?"* The copilot explains that the data records only an association, that the attendee data isn't loaded, and what would be needed to answer.

### Data model and persistence
- Tables mirror the dataset (`brands`, `contacts`, `sponsor_campaigns`, `interactions`, `qualification_history`, `opportunities`, `opportunity_history`, `activations`, `targets`, `event`) plus `tasks`, `payments`, `assumptions`, `team` and `audit_log`.
- Views `v_interactions`, `v_qualification_history` and `v_opportunity_history` deduplicate. Functions `opp_state_asof(ts)`, `qual_state_asof(ts)` and `targets_asof(ts)` give point-in-time states for SQL.
- Edits never overwrite history. An opportunity change appends a full-state version effective at the selected as-of date (23:59 IST). Original rows keep `source = 'original'`; app rows get `source = 'app'`.
- The team roster is derived from owner IDs in the data. No people are invented.

---

## 7. Testing

- `npm run test:engine` checks the engine against independently computed values (pandas on the raw xlsx) on a local Postgres: duplicates removed, confirmed 24 / ₹22.4L (₹20.0L cash + ₹2.4L in-kind), qualified 60, qualification mix, open 26 / ₹14.4L, funnel 180/109/74/60, proposals 46, target versions by date, campaign attempts/confirmed/value/health, point-in-time results on 14 Mar (17 confirmed, ₹15.05L, 53 qualified) and 11 Apr (53 dormant, 25 stalled). It also checks that the SQL guard blocks writes, multiple statements, data-modifying CTEs and `pg_sleep`, and checks calculator accuracy. **All checks pass.**
- API write paths were exercised end to end: opportunity update (no leakage into earlier dates), payment validation (in-kind rejected, over-payment rejected), tasks, campaign status, new target version, assumption change, logged interaction, new opportunity and reset.
- Copilot question set (run against the deployed app): headline metrics, a campaign diagnosis, a date-specific question (15 Mar), a what-if, task creation with confirmation, a follow-up, cash collected (must not claim receipts), activation uplift (must say the data can't answer), and a question after a data change.

---

## 8. Setup

**Deploy (about 10 minutes)**
1. Push this folder to a GitHub repo.
2. On Vercel: **Add New → Project → Import** the repo (framework is auto-detected as Next.js).
3. In the project: **Storage → Create Database → Neon (Postgres)**, connect it to the project. This sets `DATABASE_URL` automatically.
4. **Settings → Environment Variables:** add `GEMINI_API_KEY` (from Google AI Studio). Optional: `GEMINI_MODEL` to pin a model. By default the app asks the API which models the key can use, prefers the newest stable Flash model, and falls back to the Flash alias and then Flash-Lite.
5. **Redeploy.** On first request the app creates its tables and loads the original dataset.
6. Optional check: open `/api/diag` to see which Gemini models the key can use (model names and status only; the key is never shown). The copilot automatically skips models that are rate-limited or unavailable.

**Run locally**
```bash
npm install
cp .env.example .env.local   # set DATABASE_URL and GEMINI_API_KEY
npm run dev                  # http://localhost:3000
npm run test:engine          # engine checks (needs DATABASE_URL)
```

---

## 9. Tools, sources and what was reused

**Tools:** Next.js 15, React 19, TypeScript, Tailwind CSS 3, Recharts, node-postgres, react-markdown. Hosting on Vercel (Hobby), Postgres on Neon (free plan via Vercel Storage), Gemini API (Google AI Studio free tier). Python and pandas were used to convert and independently verify the dataset. AI assistance: Claude (Anthropic) helped write code and documents. Every figure was checked against the dataset with the test script and the pandas cross-checks.
**Reused:** open-source libraries only, no templates. The analytics engine, copilot tools, SQL guard and calculator were written for this project.

**External sources**
- AISHE 2023-24 district college counts (via Free Press Journal, Oct 2026): https://www.freepressjournal.in/analysis/the-aishe-report-institutional-network-of-higher-education
- Bengaluru Innovation Report 2026, startups and unicorns (via The South First): https://thesouthfirst.com/karnataka/bengaluru-consolidates-position-as-indias-ai-capital-dominates-funding/
- College fests and sponsor payment timing, Rendezvous title sponsorship (Business Standard, 2008): https://www.business-standard.com/article/beyond-business/college-fests-lose-spark-as-recession-hits-home-108122401012_1.html
- Mood Indigo sponsorship of more than ₹1 crore (DNA India): https://dnaindia.com/mumbai/report-brands-rule-at-iit-bombay-fest-1140945
- Antaragni, IIT Kanpur, raised almost ₹1 crore through sponsorship: https://home.iitk.ac.in/~shivampa/website/iitk/fest.html
- Bengaluru campus fest budgets of up to ₹30 lakh (DNA India): https://dnaindia.com/bangalore/report-big-bucks-brands-give-campus-fests-in-bangalore-corporate-touch-1427361/amp
- RISA Labs deployment footprint (Becker's): https://www.beckershospitalreview.com/healthcare-information-technology/ai/optum-ventures-backs-ai-oncology-startup-in-11m-investment/
- Gemini API pricing and free tier: https://ai.google.dev/gemini-api/docs/pricing

---

## 10. Known limitations

- The dataset is synthetic, and every 2025 warm deal closed. Real warm win rates will be lower, which is why the plan haircuts them.
- **No cash data:** cash collected is an estimate until receipts are recorded in the app. The 80%/90% collection rates and the 60% "no terms" counterfactual are assumptions.
- **No spend data:** campaign budgets and bet budgets are planning assumptions (labelled in the UI), so cost per confirmed deal is indicative only.
- **Small samples:** stage probabilities are Laplace-smoothed, and with 24 warm and 8 cold closed deals they are directional. Experiments use decision thresholds rather than significance tests.
- **Attribution** is observational (the source campaign recorded on the record); campaign differences may partly reflect different brands.
- Edits are stamped at the selected as-of date. Editing at an early date does not override versions recorded later in the original history.
- Gemini's free tier has per-minute and per-day request limits, and Google retires model names over time (2.5 models are already closed to new keys). The app discovers the available models at runtime, skips ones that are rate-limited or overloaded, and shows which model answered in each reply's "Data used" drawer.
- There are no user accounts: anyone with the link can edit (Activity log + Reset mitigate this). Real use would need authentication.
