---
title: Tailoring and Applying
summary: Run a job search that follows your preference order. Find remote-international AI roles, get referrals, tailor your resume honestly for people and ATS, track a weekly pipeline, and evaluate offers including contractor and EOR setups.
week: 16
order: 1
minutes: 30
tags: [job-search, resume, compensation]
---

The plan has you applying to lower-priority companies from [week 10](week:10) and to top targets from [week 14](week:14). This lesson sits in week 16 so you can tighten a system you're already running, but skim it in week 9, before the first application goes out.

## The strategy in one picture

Your preference order shapes the whole search.

| Tier | What | Start applying | Why |
|---|---|---|---|
| A | Remote international | Week 14 | First choice, so you want to be at your sharpest |
| B | International on-site (with relocation) | Week 14 | Strong option; visas add weeks to the timeline |
| C | Indian product companies, MNCs, AI startups | Week 10 | Real options, and real interview practice |

Tier C isn't a practice tier. Some of these companies are excellent, and an offer from one is a real outcome as well as useful leverage. But your first loops after a long gap will be rusty (Celonis showed that), and it's better for the rust to come off in tier C than in tier A.

Every application moves through the same pipeline:

```mermaid
flowchart LR
  A["Sourced"] --> B["Qualified: open to India? real fit?"]
  B --> C["Referral asked"]
  B --> D["Tailored application sent"]
  C --> D
  D --> E["Recruiter screen"]
  E --> F["Interview loop"]
  F --> G["Offer: evaluate and negotiate"]
  E --> X["Rejected or no reply"]
  F --> X
  X --> Y["Debrief into the plan"]
```

## Where remote-international AI roles are found

### The channels
1. **Company career pages.** The most reliable source. Remote-first companies label roles "Remote (Worldwide)", "Remote (EMEA/APAC)" or "Remote, India". Many host listings on applicant-tracking systems such as Greenhouse, Lever or Ashby, and searching those for "AI engineer" plus "remote" finds roles that never reach job boards. Keep a list of 40–60 target companies and check it weekly.
2. **Curated remote job boards.** Sites that list only remote jobs. Many listings are limited to the US or EU, so read the location line first.
3. **LinkedIn.** Set alerts for several titles (below) with the Remote filter. Watch for hiring managers posting that they're hiring; replying to a person usually beats applying to a listing.
4. **Referrals.** The highest-converting channel. More below.
5. **Communities.** AI engineering Discord and Slack groups, open-source projects, meetups, the monthly "Who is hiring?" thread on Hacker News, and startup job boards such as Y Combinator's. People who've seen your work are far likelier to refer you.
6. **Recruiters and agencies.** Legitimate ones are paid by the company. Never pay a recruiter.

### Titles to search
AI Engineer · Applied AI Engineer · LLM Engineer · GenAI Engineer · AI Software Engineer · Full-stack Engineer (AI) · Product Engineer (AI) · Forward Deployed Engineer. The same job hides under many names.

### Read the "remote" fine print
- "Remote (US)" or "US only" almost always means you need the right to work in the US. Skip it unless the posting says otherwise.
- Look for "anywhere", "worldwide", "APAC", "India", "contractor", or the name of an employer-of-record provider such as Deel or Oyster.
- Check the time-zone overlap. India is UTC+5:30 all year. Central Europe is 4.5 hours behind you in winter and 3.5 in summer. US Eastern is 10.5 hours behind (9.5 in summer), and US Pacific 13.5 (12.5 in summer). Four hours of overlap with Europe fits your normal day; four hours with California means late nights.

::video{id="hKpY693YUo8" title="If I Were Looking For A Tech Job in 2026 — A Life Engineered"}

## Referral outreach

A referral doesn't get you the job; the Celonis round came through one. What it does is get a human to read your application. For remote roles, where one listing can draw a very large number of applicants, that's often the difference between a reply and silence.

Ask, in this order: people who already know your work (ex-colleagues from Tern and Conciselabs, college alumni), then second-degree connections they can introduce, then engineers on the target team, ideally ones working on AI features.

Rules:
- One specific role per ask, with the job ID. Never "refer me to anything".
- Make it easy with a three-line summary they can paste into the referral form.
- Never send identical text to several people at one company.
- Follow up once, then let it go.

### Template 1: connection note to an engineer you don't know
Connection notes are short, so keep it to about 200 characters.

```text
Hi [Name], I'm an AI engineer (RAG, evals, voice AI) applying for [Role] at [Company]. [One genuine line about their work or post.] Could I ask you two quick questions about the team?
```

### Template 2: the ask, after they accept

```text
Thanks for connecting, [Name].

Quick background: I have four years of full-stack experience in Python and TypeScript, and I build production LLM systems. At Tern Group I built a Braintrust evaluation workflow that raised AI assessment accuracy from 58% to 93%. I now build document-AI and RAG tools at Digital India Corporation (deployed at MeitY).

I'm applying for [Role] ([job ID]). Where I match best:
- [Requirement from the job description] → [your evidence]
- [Requirement from the job description] → [your evidence]

Would you be comfortable referring me? I've attached my resume and a three-line summary you can paste into the form. If it isn't a fit, no problem at all. I'd still value a one-line answer to [one specific question about the team].

Thanks,
Yogesh
```

### Template 3: the paste-ready summary

```text
[Your full name], AI Engineer (4 years full-stack, Python/TypeScript)
- Raised AI assessment accuracy from 58% to 93% with a Braintrust eval workflow (Tern Group)
- Built a real-time voice AI interview platform that cut manual screening effort by 80%
- Builds LLM document-AI and RAG tools at Digital India Corporation (MeitY) [add a measured result once you have one]
```

### Template 4: one follow-up, after 5–7 days

```text
Hi [Name], bringing this back to the top of your inbox in case it got buried. Completely fine if now isn't a good time. Thanks either way!
```

### Template 5: close the loop

```text
Hi [Name], thanks again for the referral. Quick update: [I've reached the final round / it didn't work out this time]. I really appreciated your help, and if I can ever return the favour, just ask.
```

:::tip[Keep a warm list]
Note everyone who replied kindly, whether or not they referred you. Send them a short update when something changes. These are your future referrals, and some will become colleagues.
:::

## Tailoring the resume to each job, honestly

The master resume stays honest (see section 5 of the [resume review](guide:resume-review)). Tailoring changes order and emphasis, never facts. Budget 20–30 minutes per application.

1. **Read the job description twice.** Mark the must-haves and the nice-to-haves.
2. **Build a keyword map** (below). Only true matches go on the resume.
3. **Adjust the profile's last sentence** to echo the role: "…building RAG and evaluation systems" for a RAG-heavy role, "…shipping full-stack LLM features" for a product role.
4. **Reorder bullets** in each role so the most relevant one comes first.
5. **Reorder the skills line** so their stack comes first, where you genuinely have it.
6. **Check the gaps.** For a must-have you lack, point at adjacent experience in your note to the recruiter, or skip the role.
7. **Save the version you sent** in a folder for that company. You'll re-read it the night before the interview.

### Keyword mapping table
An example for a made-up full-stack AI engineer posting:

| The job description says | Your true evidence | Where it goes | Use it? |
|---|---|---|---|
| "Build and evaluate RAG pipelines" | MeitY conversational RAG; flagship RAG with an eval harness | MeitY RAG bullet first; Projects | Yes |
| "LLM evaluation" | Braintrust workflow, 58% → 93% | First Tern bullet; profile | Yes |
| "TypeScript, React, Next.js" | The Tern voice platform | Skills order; Tern bullet | Yes |
| "Agents, tool calling" | Friday, super-agent | Projects | Yes, if you can walk through the code |
| "Kubernetes" | None | Nowhere | No. Don't add it |
| "Fine-tuning" | Awareness from [week 10](week:10) | Not on the resume | Discuss in the interview as knowing when you'd choose it, and why |

### ATS do's and don'ts
An ATS (applicant tracking system) parses your PDF into fields before a person sees it. A resume that parses badly can be filtered out or look broken to the recruiter.

| Do | Don't |
|---|---|
| Single-column layout | Two columns, tables or text boxes |
| Standard headings: Summary, Experience, Projects, Skills, Education | Creative headings like "My Journey" |
| A text-based PDF. Test it: select all, copy, and paste into a plain-text editor. If the text is garbled or out of order, the ATS sees the same | Scanned or image-based PDFs |
| Title, employer and dates on one line, e.g. "Mar 2026 – Present" | Dates or contact details in headers and footers |
| Spell out key acronyms once: "Retrieval-Augmented Generation (RAG)" | Skill bars, star ratings, icons, photos |
| Write URLs out in full | A hyperlinked word like "GitHub" with no visible address |
| Use words from the job description that are true for you | Keyword stuffing or hidden white text. Recruiters see it, and it reads as dishonest |

Keep two versions of each tailored resume: the designed PDF for people (referrals and emails), and a plain single-column version for portals.

:::yourwork[Before the first application]
- Every `[MEASURE]` and `[CONFIRM]` marker from the [resume review](guide:resume-review) is resolved, or its clause is deleted.
- The current role names your employer of record, Digital India Corporation, so background checks match.
- The impact strip appears only in the designed PDF, not the ATS version.
- The only numbers are the three real ones (58% → 93%, 60 → 5 minutes, 80% less manual effort) plus anything you've since measured properly.
:::

## LinkedIn and GitHub alignment

Recruiters open your LinkedIn and GitHub within seconds of reading your resume. If the three disagree, it looks careless at best.

- [ ] LinkedIn headline matches your positioning, e.g. "AI Engineer · LLM apps, RAG, evals · Python/TypeScript"
- [ ] About section: three short paragraphs mirroring the resume profile, with real numbers only
- [ ] Job titles, employers and dates match the resume exactly, including Digital India Corporation
- [ ] Featured section shows the flagship repo and one write-up of something you measured
- [ ] "Open to work" is visible to recruiters only, with your target titles, Remote, and preferred locations
- [ ] Top skills pinned: RAG, LLM evaluation, Python
- [ ] GitHub bio updated; 4–6 pinned repos, each with a README you wrote and can defend
- [ ] One short technical post every week or two from your flagship work, such as what changed when you added a reranker, with numbers

## Pipeline tracking

Keep one tracker. A spreadsheet is enough, with these columns:

| Column | Example |
|---|---|
| Company and tier | [Company], A |
| Role | AI Engineer, [job ID] |
| Source | Career page, LinkedIn, referral or community |
| Referral | [Name], asked on [date], [status] |
| Applied | [date], resume version [v] |
| Stage | Sourced → Qualified → Referral asked → Applied → Screen → Loop → Offer, Rejected or Withdrawn |
| Next action | What, and by when |
| Notes | Interview notes, outcome, debrief |

### Weekly targets (a suggestion, not a rule)
A properly tailored application takes 20–30 minutes. Fit applications into your ~11 hours rather than stacking them on top.

| Weeks | Tailored applications | Referral asks | Also |
|---|---|---|---|
| W10–W13 | About 5 a week, tier C | 2 a week | Debrief every real screen |
| W14 onward | About 10 a week, mostly tiers A and B | 3 a week | One follow-up sweep and one mock interview a week |

Adjust to how your weeks actually go. Consistency matters more than the exact numbers.

### Read your funnel
Review the tracker every Sunday, alongside your progress log.
- **Few replies** (roughly, fewer than two or three screens from 30 tailored applications): the problem is upstream. Check targeting (are these roles open to someone in India?), the top third of your resume, and keyword fit.
- **Screens but no loops:** work on your intro, reason for leaving, and salary handling.
- **Loops but no offers:** debrief every rejection into the plan, as in the [interview-day playbook](lesson:interview-day-playbook).
- **Track replies by source**, and move time towards whatever converts best (usually referrals).

## Sequencing: practice first, top targets later

| Weeks | Apply to | Why |
|---|---|---|
| W10–W13 | Tier C | Real interviews while you're still learning; each one is a mock with real stakes |
| W14–W16 | Tiers A and B, plus continuing tier C | Loops take two to six weeks, so top-target rounds land from about W15, when you're sharpest |
| After W16 | Keep the pipeline full | DSA and mocks continue while you interview |

Two cautions:
- **Don't use a dream company for practice.** Many companies make you wait several months, often 6–12, before you can reapply after a rejection.
- **Don't accept an early offer under pressure** while tier A or B loops are running. Ask for time: "Thank you, I'm genuinely excited about this. I'm in final rounds elsewhere and want to make a decision I can fully commit to. Could I have until [date] to respond?"

## Notice period questions

Recruiters ask "What's your notice period?" and "Can you join sooner?" early, especially in India.

First find out the facts: your notice period, and whether early release or a buyout is possible, from your Digital India Corporation contract or appointment letter. Notice period: [check your contract]. Government-linked roles can have their own terms, so read them rather than assuming private-sector norms apply.

:::interview[What's your notice period?]
"My contractual notice period is [X days]. I'll request an early release once I have an offer, and I'll confirm a firm joining date then. I'd rather give you a date I can keep than an optimistic one."
:::

- Don't call yourself an immediate joiner if you aren't. It comes out at the offer stage.
- Don't resign before you have a signed offer.
- International remote employers are often flexible on start dates, but onboarding through an employer of record can add a week or more of paperwork.

## Compensation basics for remote international roles

:::note[Not tax or legal advice]
This section is general orientation. Rules change and depend on your situation. Talk to a chartered accountant (CA) before signing a contractor agreement, and before comparing offers paid in different currencies.
:::

### Bands vary widely
There's no single "remote salary". Companies usually take one of three approaches:
- **Location-based pay:** the band is adjusted to your country. This is the most common.
- **Regional bands:** one band for a region such as APAC or EMEA.
- **Global pay:** the same band wherever you live. Less common, and attractive when you find it.

So a remote role from India may pay well above Indian product-company offers, or not much above them. Don't assume either way. Find out.

### How to research a range
1. **Ask the recruiter early:** "What range is budgeted for this role, for someone based in India?"
2. **Read posted ranges.** Some places now require them in job ads. Even if your pay is location-adjusted, the range shows how the company values the role.
3. **Use salary-data sites** with self-reported pay, filtered by company, level and location. Distrust single data points.
4. **Ask engineers in India who work remotely** for foreign companies, in communities or through your referrers.
5. **Know your alternatives.** Tier C offers set your walk-away number.

Before any pay conversation, write down three numbers: **walk-away**, **target** and **stretch**.

### Answering "What are your salary expectations?"
Try not to name the first number. If you must, give a researched range whose bottom is your target, not your walk-away.

:::interview[What are your salary expectations?]
**First, deflect politely:** "I'd like to understand the scope of the role first. Could you share the range budgeted for it?"

**If they share a range:** "Thanks, that's helpful. Based on what I know so far, I'd expect to be in the upper part of that range, given my experience shipping LLM systems with measured eval results."

**If they insist on a number:** "From my research on remote AI engineering roles at similar companies, I'm looking at [range in their currency]. I'm flexible on how that's split across base, equity and benefits."

**If an Indian recruiter asks for your current CTC:** "My current CTC is [X]. My expectation is based on this role's scope and the market for AI engineers rather than a percentage hike, so I'm targeting [range]."
:::

Never misstate your current pay. Background checks often ask for payslips.

This video's examples are US-focused. The principles carry over (be gracious, avoid naming the first number, let them make the offer, anchor high if you must). The current-CTC question is the India-specific part.

::video{id="tOItNxOu0bs" title="What Are Your Salary Expectations? — Jeff H Sipe (Practice Interviews)"}

### Evaluating an offer

| Component | What to check |
|---|---|
| Base | Currency, gross or net, how often you're paid, and who pays you (the company, an employer of record, or a payments platform) |
| Bonus | Target percentage; guaranteed or discretionary |
| Equity | Options or RSUs; vesting (four years with a one-year cliff is common); strike price; whether contractors or EOR employees can actually receive it; the exercise window after leaving. At early startups, treat its value as uncertain |
| Benefits | Health insurance (and whether family is covered), PF and gratuity where applicable, paid leave, equipment and internet allowance, learning budget |
| Working terms | Required overlap hours, on-call, notice period on both sides |
| Contract terms | IP assignment, non-compete or non-solicit clauses, termination conditions |

### Employee, EOR or contractor
Foreign companies without an Indian entity usually hire you in one of two ways.

**Employer of record (EOR).** A third-party company legally employs you in India on the foreign company's behalf. It runs rupee payroll, deducts tax at source (TDS), handles statutory items such as PF where they apply, and issues payslips. Day to day, you work for the foreign company like any other team member.

**Contractor.** You sign a services agreement and invoice the company, usually monthly, sometimes through a payments platform. You're paid in foreign currency, which your bank converts to rupees. Usually nobody deducts tax for you, so you pay advance tax yourself. There's no PF, gratuity or insurance unless negotiated, and the contract is easier to end.

| | Employee (Indian entity) | EOR | Contractor |
|---|---|---|---|
| Who legally employs you | The company's Indian entity | The EOR provider | No one; you provide a service |
| Tax | TDS by the employer | TDS by the EOR | You pay advance tax; ask a CA whether a presumptive scheme for professionals applies |
| Payslips, Form 16 | Yes | Yes | No; you keep invoices and bank remittance records |
| Benefits | Company policy plus statutory | Statutory plus whatever the company adds | None unless negotiated |
| Stability | Highest | High | Lowest; read the termination clause |
| Currency | Rupees | Usually rupees | Usually USD or EUR, converted by your bank |

As a contractor, at a high level:
- **Foreign income is taxable in India** if you're an Indian tax resident.
- **GST** can become relevant above a turnover threshold. Exports of services get special treatment, but with conditions. This is exactly the question to take to a CA.
- **Keep proof of every inward remittance.** Banks issue a certificate or advice for each foreign payment you receive. You'll need these records.
- **Forex costs add up.** Banks and platforms take a margin on the exchange rate plus fees. A small percentage on every payment adds up over a year, so compare the rupees you actually receive per dollar, not the advertised rate.

:::warning[Compare like with like]
Don't compare a contractor's USD figure directly with an Indian CTC. Convert it, then subtract what you'd now pay for yourself: health insurance, retirement savings in place of PF, unpaid leave, accounting fees and forex costs. Only then compare.
:::

## Red flags in postings and processes

Walk away, or at least slow down and verify, when you see:
- **Any request for money:** training fees, equipment deposits, "verification" charges.
- **An offer without a real interview**, or interviews held only over chat apps.
- **Requests for Aadhaar, PAN or bank details** before a written offer from a verifiable company email address.
- **Take-homes that look like product work:** unpaid, longer than about 4–6 hours, or "build our MVP".
- **A vague or contradictory role:** "AI ninja", fifteen unrelated technologies, or "10 years of LLM experience".
- **"Remote" that isn't:** regular office days, or full overlap with US Pacific hours that the posting doesn't mention.
- **Pay only in crypto, or equity only**, for a full-time role.
- **Endless reposting** of the same role for months, or visibly high turnover on LinkedIn.
- **An unclear employing entity**, or contract terms that change after the offer.
- **Pressure tactics** such as "accept within 24 hours".

Before a final round, spend ten minutes on due diligence: the product, employee count and tenure on LinkedIn, recent funding or news, employee reviews, and ideally a short chat with a current engineer.

## Check yourself

:::question[Where do you find remote-international AI roles, and what does "Remote (US)" usually mean?]
Company career pages (including ATS-hosted job pages), curated remote boards, LinkedIn alerts and hiring-manager posts, referrals, and communities such as AI engineering groups, open-source projects and "Who is hiring?" threads. "Remote (US)" almost always means you need US work authorization, so I look for "anywhere", "APAC", "India", "contractor" or an EOR mention, and I check the time-zone overlap.
:::

:::question[Write a connection note to an engineer at a company you're targeting.]
About 200 characters: "Hi [Name], I'm an AI engineer (RAG, evals, voice AI) applying for [Role] at [Company]. [One genuine line about their work.] Could I ask you two quick questions about the team?" After they accept, I send the ask with the job ID, two requirement-to-evidence matches, my resume and a paste-ready three-line summary.
:::

:::question[How do you tailor a resume without being dishonest?]
The master resume holds only true, defensible facts. For each job I map the job description's keywords to real evidence, reorder bullets and skills so the most relevant come first, and adjust the profile's last sentence. I never add a skill or number I can't defend through three follow-ups. Gaps get mentioned as adjacent experience, or I skip the role.
:::

:::question[What makes a resume ATS-friendly, and how do you test it?]
Single column, standard headings, a text-based PDF, titles and dates on one line, acronyms spelled out once, URLs written in full, and no tables, text boxes, icons, skill bars or keyword stuffing. To test it, I select all text in the PDF and paste it into a plain-text editor. If it's garbled or out of order, the ATS sees the same.
:::

:::question[What are your weekly application targets, and how do you tell where your funnel is broken?]
As a suggestion: about 5 tailored applications and 2 referral asks a week in W10–W13, then about 10 and 3 from W14. Few replies means an upstream problem (targeting, the resume's top third, keyword fit). Screens without loops means the intro, reason for leaving or salary handling. Loops without offers means debriefing each rejection into the plan.
:::

:::question[A recruiter asks, "What are your salary expectations?" Answer it.]
"I'd like to understand the scope first. Could you share the range budgeted for this role?" If they share one, I aim for the upper part, with a reason. If they insist, I give a researched range in their currency whose bottom is my target, and say I'm flexible on the mix of base, equity and benefits. If asked for current CTC, I state it truthfully and say my expectation is based on the role and market, not a percentage hike.
:::

:::question[What's the difference between an employer of record (EOR) and a contractor arrangement?]
With an EOR, a third-party company legally employs me in India for the foreign company. It runs rupee payroll, deducts TDS, handles statutory items and issues payslips. As a contractor I invoice the company, get paid in foreign currency, pay advance tax myself, handle GST questions with a CA, and get no statutory benefits unless negotiated. So a contractor figure has to be compared after subtracting those costs.
:::

:::question[Name five red flags in a job posting or hiring process.]
Any request for money; an offer without a real interview, or interviews only over chat apps; requests for Aadhaar, PAN or bank details before a written offer; long unpaid take-homes that look like real product work; vague or contradictory requirements; pay only in crypto; an unclear employing entity; and pressure to accept within a day.
:::
