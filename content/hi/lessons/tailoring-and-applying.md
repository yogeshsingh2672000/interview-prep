---
title: Tailoring और Applying
summary: अपनी preference order के हिसाब से job search चलाएँ। Remote-international AI roles ढूँढें, referrals लें, लोगों और ATS दोनों के लिए resume ईमानदारी से tailor करें, हर हफ़्ते pipeline track करें, और offers evaluate करें, contractor और EOR setups समेत।
week: 16
order: 1
minutes: 30
tags: [job-search, resume, compensation]
source_hash: 5729cfd1839f
---

Plan के हिसाब से आप [week 10](week:10) से lower-priority companies में और [week 14](week:14) से top targets में apply करते हैं। यह lesson week 16 में इसलिए रखा है ताकि आप उस system को और कस सकें जो पहले से चल रहा है, लेकिन इसे week 9 में, पहली application भेजने से पहले, एक बार सरसरी नज़र से पढ़ लें।

## एक तस्वीर में पूरी strategy

आपकी preference order पूरी search को shape करती है।

| Tier | क्या | Apply कब शुरू करें | क्यों |
|---|---|---|---|
| A | Remote international | Week 14 | पहली पसंद है, इसलिए आप तब सबसे तेज़ form में होने चाहिए |
| B | International on-site (relocation के साथ) | Week 14 | मज़बूत option; visas timeline में हफ़्ते जोड़ देते हैं |
| C | Indian product companies, MNCs, AI startups | Week 10 | असली options, और असली interview practice |

Tier C कोई practice tier नहीं है। इनमें से कुछ companies बेहतरीन हैं, और इनमें से किसी का offer एक असली outcome भी है और काम का leverage भी। लेकिन लंबे gap के बाद आपके पहले loops में जंग लगी होगी (Celonis ने यह दिखाया), और बेहतर है कि यह जंग tier A के बजाय tier C में उतरे।

हर application एक ही pipeline से गुज़रती है:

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

## Remote-international AI roles कहाँ मिलते हैं

### Channels
1. **Company career pages.** सबसे भरोसेमंद source। Remote-first companies roles पर "Remote (Worldwide)", "Remote (EMEA/APAC)" या "Remote, India" लिखती हैं। कई companies listings को Greenhouse, Lever या Ashby जैसे applicant-tracking systems पर host करती हैं, और उन पर "AI engineer" और "remote" search करने से ऐसे roles मिलते हैं जो job boards तक कभी पहुँचते ही नहीं। 40–60 target companies की list रखें और हर हफ़्ते check करें।
2. **Curated remote job boards.** ऐसी sites जो सिर्फ़ remote jobs list करती हैं। कई listings सिर्फ़ US या EU तक सीमित होती हैं, इसलिए पहले location वाली line पढ़ें।
3. **LinkedIn.** Remote filter के साथ कई titles (नीचे) के alerts set करें। ऐसे hiring managers पर नज़र रखें जो post करते हैं कि वे hire कर रहे हैं; किसी इंसान को reply करना आमतौर पर listing पर apply करने से बेहतर होता है।
4. **Referrals.** सबसे ज़्यादा convert होने वाला channel। नीचे और details हैं।
5. **Communities.** AI engineering के Discord और Slack groups, open-source projects, meetups, Hacker News पर हर महीने आने वाला "Who is hiring?" thread, और Y Combinator जैसे startup job boards। जिन लोगों ने आपका काम देखा है, उनके आपको refer करने की संभावना कहीं ज़्यादा होती है।
6. **Recruiters और agencies.** असली recruiters को company pay करती है। किसी recruiter को कभी pay न करें।

### Search करने वाले titles
AI Engineer · Applied AI Engineer · LLM Engineer · GenAI Engineer · AI Software Engineer · Full-stack Engineer (AI) · Product Engineer (AI) · Forward Deployed Engineer। एक ही job कई नामों के पीछे छिपी होती है।

### "Remote" की बारीकियाँ पढ़ें
- "Remote (US)" या "US only" का मतलब लगभग हमेशा यह होता है कि आपको US में काम करने का अधिकार चाहिए। जब तक posting कुछ और न कहे, इसे छोड़ दें।
- "anywhere", "worldwide", "APAC", "India", "contractor", या Deel या Oyster जैसे किसी employer-of-record provider का नाम ढूँढें।
- Time-zone overlap check करें। India पूरे साल UTC+5:30 पर है। Central Europe सर्दियों में आपसे 4.5 घंटे पीछे और गर्मियों में 3.5 घंटे पीछे है। US Eastern 10.5 घंटे पीछे है (गर्मियों में 9.5), और US Pacific 13.5 (गर्मियों में 12.5)। Europe के साथ चार घंटे का overlap आपके normal दिन में fit हो जाता है; California के साथ चार घंटे का मतलब देर रात तक काम।

::video{id="hKpY693YUo8" title="If I Were Looking For A Tech Job in 2026 — A Life Engineered"}

## Referral outreach

Referral से job नहीं मिलती; Celonis वाला round भी एक referral से ही आया था। Referral बस इतना करता है कि कोई इंसान आपकी application पढ़ ले। Remote roles में, जहाँ एक listing पर बहुत ज़्यादा applicants आ सकते हैं, अक्सर यही reply और चुप्पी के बीच का फ़र्क होता है।

इस क्रम में पूछें: पहले वे लोग जो आपका काम पहले से जानते हैं (Tern और Conciselabs के पुराने colleagues, college alumni), फिर second-degree connections जिनसे वे introduce करा सकें, फिर target team के engineers, हो सके तो वे जो AI features पर काम कर रहे हैं।

Rules:
- हर ask में एक specific role, job ID के साथ। कभी "refer me to anything" नहीं।
- उनका काम आसान करें, एक तीन-line summary के साथ जिसे वे referral form में paste कर सकें।
- एक ही company में कई लोगों को एक जैसा text कभी न भेजें।
- एक बार follow up करें, फिर छोड़ दें।

### Template 1: किसी अनजान engineer को connection note
Connection notes छोटे होते हैं, इसलिए लगभग 200 characters में रखें।

```text
Hi [Name], I'm an AI engineer (RAG, evals, voice AI) applying for [Role] at [Company]. [One genuine line about their work or post.] Could I ask you two quick questions about the team?
```

### Template 2: उनके accept करने के बाद असली ask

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

### Template 3: paste करने के लिए तैयार summary

```text
[Your full name], AI Engineer (4 years full-stack, Python/TypeScript)
- Raised AI assessment accuracy from 58% to 93% with a Braintrust eval workflow (Tern Group)
- Built a real-time voice AI interview platform that cut manual screening effort by 80%
- Builds LLM document-AI and RAG tools at Digital India Corporation (MeitY) [add a measured result once you have one]
```

### Template 4: 5–7 दिन बाद एक follow-up

```text
Hi [Name], bringing this back to the top of your inbox in case it got buried. Completely fine if now isn't a good time. Thanks either way!
```

### Template 5: बात पूरी करें

```text
Hi [Name], thanks again for the referral. Quick update: [I've reached the final round / it didn't work out this time]. I really appreciated your help, and if I can ever return the favour, just ask.
```

:::tip[एक warm list रखें]
हर उस व्यक्ति को note करें जिसने अच्छे से reply किया, चाहे उसने refer किया हो या नहीं। जब कुछ बदले, उन्हें एक छोटा update भेजें। यही आपके future referrals हैं, और कुछ आगे चलकर colleagues भी बनेंगे।
:::

## हर job के लिए resume ईमानदारी से tailor करना

Master resume ईमानदार रहता है ([resume review](guide:resume-review) का section 5 देखें)। Tailoring order और emphasis बदलती है, facts कभी नहीं। हर application के लिए 20–30 minutes का budget रखें।

1. **Job description दो बार पढ़ें।** Must-haves और nice-to-haves mark करें।
2. **एक keyword map बनाएँ** (नीचे)। Resume पर सिर्फ़ सच्चे matches जाते हैं।
3. **Profile का आखिरी वाक्य adjust करें** ताकि वह role से मेल खाए: RAG-heavy role के लिए "…building RAG and evaluation systems", product role के लिए "…shipping full-stack LLM features"।
4. **हर role में bullets का order बदलें** ताकि सबसे relevant bullet पहले आए।
5. **Skills line का order बदलें** ताकि उनका stack पहले आए, जहाँ वह सच में आपके पास है।
6. **Gaps check करें।** जो must-have आपके पास नहीं है, उसके लिए recruiter को भेजे note में मिलते-जुलते experience की तरफ़ इशारा करें, या role छोड़ दें।
7. **जो version भेजा, उसे save करें** उस company के folder में। Interview से एक रात पहले आप इसे दोबारा पढ़ेंगे।

### Keyword mapping table
एक काल्पनिक full-stack AI engineer posting का example:

| Job description में लिखा है | आपका सच्चा evidence | यह कहाँ जाएगा | Use करें? |
|---|---|---|---|
| "Build and evaluate RAG pipelines" | MeitY conversational RAG; eval harness वाला flagship RAG | MeitY RAG bullet सबसे पहले; Projects | हाँ |
| "LLM evaluation" | Braintrust workflow, 58% → 93% | Tern का पहला bullet; profile | हाँ |
| "TypeScript, React, Next.js" | Tern voice platform | Skills order; Tern bullet | हाँ |
| "Agents, tool calling" | Friday, super-agent | Projects | हाँ, अगर आप code walk through कर सकते हैं |
| "Kubernetes" | कुछ नहीं | कहीं नहीं | नहीं। इसे add न करें |
| "Fine-tuning" | [Week 10](week:10) से जानकारी | Resume पर नहीं | Interview में इस तरह discuss करें कि आप जानते हैं इसे कब और क्यों चुनेंगे |

### ATS के do's और don'ts
ATS (applicant tracking system) किसी इंसान के देखने से पहले आपकी PDF को fields में parse करता है। जो resume ठीक से parse नहीं होता, वह filter हो सकता है या recruiter को टूटा-फूटा दिख सकता है।

| Do | Don't |
|---|---|
| Single-column layout | Two columns, tables या text boxes |
| Standard headings: Summary, Experience, Projects, Skills, Education | "My Journey" जैसी creative headings |
| Text-based PDF। Test करें: select all, copy, और plain-text editor में paste करें। अगर text गड़बड़ है या क्रम बिगड़ा है, तो ATS को भी वैसा ही दिखता है | Scanned या image-based PDFs |
| Title, employer और dates एक line में, जैसे "Mar 2026 – Present" | Headers और footers में dates या contact details |
| Key acronyms एक बार पूरा लिखें: "Retrieval-Augmented Generation (RAG)" | Skill bars, star ratings, icons, photos |
| URLs पूरे लिखें | "GitHub" जैसा hyperlinked शब्द जिसमें address दिखता ही नहीं |
| Job description के वे शब्द use करें जो आप पर सच में लागू होते हैं | Keyword stuffing या छिपा हुआ white text। Recruiters इसे देख लेते हैं, और यह बेईमानी लगती है |

हर tailored resume के दो versions रखें: लोगों के लिए designed PDF (referrals और emails), और portals के लिए एक plain single-column version।

:::yourwork[पहली application से पहले]
- [Resume review](guide:resume-review) के हर `[MEASURE]` और `[CONFIRM]` marker को resolve करें, या उसका clause delete करें।
- Current role में आपके employer of record, Digital India Corporation, का नाम हो, ताकि background checks match करें।
- Impact strip सिर्फ़ designed PDF में हो, ATS version में नहीं।
- Numbers सिर्फ़ तीन असली वाले हों (58% → 93%, 60 → 5 minutes, 80% कम manual effort), साथ में वह जो आपने तब से ठीक से measure किया हो।
:::

## LinkedIn और GitHub alignment

Recruiters आपका resume पढ़ने के कुछ seconds के अंदर आपका LinkedIn और GitHub खोलते हैं। अगर तीनों आपस में मेल नहीं खाते, तो यह कम से कम लापरवाही लगती है।

- [ ] LinkedIn headline आपकी positioning से match करे, जैसे "AI Engineer · LLM apps, RAG, evals · Python/TypeScript"
- [ ] About section: resume profile जैसे तीन छोटे paragraphs, सिर्फ़ असली numbers के साथ
- [ ] Job titles, employers और dates resume से बिल्कुल match करें, Digital India Corporation समेत
- [ ] Featured section में flagship repo और किसी measured चीज़ पर एक write-up दिखे
- [ ] "Open to work" सिर्फ़ recruiters को दिखे, आपके target titles, Remote, और preferred locations के साथ
- [ ] Top skills pinned हों: RAG, LLM evaluation, Python
- [ ] GitHub bio updated हो; 4–6 pinned repos, हर एक में README जो आपने लिखा हो और defend कर सकें
- [ ] हर एक-दो हफ़्ते में अपने flagship काम से एक छोटा technical post, जैसे reranker जोड़ने पर क्या बदला, numbers के साथ

## Pipeline tracking

एक ही tracker रखें। Spreadsheet काफ़ी है, इन columns के साथ:

| Column | Example |
|---|---|
| Company और tier | [Company], A |
| Role | AI Engineer, [job ID] |
| Source | Career page, LinkedIn, referral या community |
| Referral | [Name], [date] को पूछा, [status] |
| Applied | [date], resume version [v] |
| Stage | Sourced → Qualified → Referral asked → Applied → Screen → Loop → Offer, Rejected या Withdrawn |
| Next action | क्या, और कब तक |
| Notes | Interview notes, outcome, debrief |

### Weekly targets (एक सुझाव, कोई rule नहीं)
ठीक से tailor की गई application में 20–30 minutes लगते हैं। Applications को अपने ~11 घंटों के अंदर fit करें, उनके ऊपर ढेर न लगाएँ।

| Weeks | Tailored applications | Referral asks | साथ में |
|---|---|---|---|
| W10–W13 | लगभग 5 हर हफ़्ते, tier C | हर हफ़्ते 2 | हर असली screen का debrief |
| W14 से आगे | लगभग 10 हर हफ़्ते, ज़्यादातर tiers A और B | हर हफ़्ते 3 | हर हफ़्ते एक follow-up sweep और एक mock interview |

आपके हफ़्ते असल में कैसे जाते हैं, उसके हिसाब से adjust करें। Exact numbers से ज़्यादा consistency मायने रखती है।

### अपना funnel पढ़ें
हर Sunday tracker review करें, अपने progress log के साथ।
- **कम replies** (मोटे तौर पर, 30 tailored applications से दो-तीन से कम screens): problem upstream है। Targeting check करें (क्या ये roles India में बैठे किसी व्यक्ति के लिए open हैं?), resume का ऊपरी एक-तिहाई हिस्सा, और keyword fit।
- **Screens हैं लेकिन loops नहीं:** अपने intro, छोड़ने की वजह, और salary handling पर काम करें।
- **Loops हैं लेकिन offers नहीं:** हर rejection का debrief करके उसे plan में डालें, जैसा [interview-day playbook](lesson:interview-day-playbook) में बताया है।
- **Source के हिसाब से replies track करें**, और time उस तरफ़ ले जाएँ जो सबसे अच्छा convert करता है (आमतौर पर referrals)।

## Sequencing: पहले practice, top targets बाद में

| Weeks | किसमें apply करें | क्यों |
|---|---|---|
| W10–W13 | Tier C | जब आप अभी सीख रहे हैं तब असली interviews; हर एक असली दाँव वाला mock है |
| W14–W16 | Tiers A और B, साथ में tier C जारी | Loops में दो से छह हफ़्ते लगते हैं, इसलिए top-target rounds लगभग W15 से आते हैं, जब आप सबसे तेज़ form में होते हैं |
| W16 के बाद | Pipeline भरी रखें | Interview देते हुए भी DSA और mocks जारी रहते हैं |

दो सावधानियाँ:
- **Dream company को practice के लिए use न करें।** कई companies rejection के बाद दोबारा apply करने से पहले कई महीने, अक्सर 6–12, इंतज़ार कराती हैं।
- **Tier A या B के loops चल रहे हों तो दबाव में कोई early offer accept न करें।** Time माँगें (यह line English में बोलें): "Thank you, I'm genuinely excited about this. I'm in final rounds elsewhere and want to make a decision I can fully commit to. Could I have until [date] to respond?"

## Notice period वाले सवाल

Recruiters "What's your notice period?" और "Can you join sooner?" जल्दी पूछते हैं, खासकर India में।

पहले facts पता करें: अपने Digital India Corporation contract या appointment letter से अपना notice period, और क्या early release या buyout possible है। Notice period: [check your contract]। Government-linked roles की अपनी terms हो सकती हैं, इसलिए यह मानने के बजाय कि private-sector वाले norms लागू होंगे, उन्हें पढ़ें।

:::interview[What's your notice period?]
"My contractual notice period is [X days]. I'll request an early release once I have an offer, and I'll confirm a firm joining date then. I'd rather give you a date I can keep than an optimistic one."
:::

- अगर आप immediate joiner नहीं हैं, तो खुद को immediate joiner न कहें। Offer stage पर यह सामने आ जाता है।
- Signed offer मिलने से पहले resign न करें।
- International remote employers अक्सर start dates पर flexible होते हैं, लेकिन employer of record के ज़रिए onboarding में एक हफ़्ते या उससे ज़्यादा की paperwork जुड़ सकती है।

## Remote international roles के लिए compensation की basics

:::note[यह tax या legal advice नहीं है]
यह section सिर्फ़ general समझ के लिए है। Rules बदलते रहते हैं और आपकी स्थिति पर निर्भर करते हैं। Contractor agreement sign करने से पहले, और अलग-अलग currencies में मिलने वाले offers compare करने से पहले, किसी chartered accountant (CA) से बात करें।
:::

### Bands बहुत अलग-अलग होते हैं
कोई एक "remote salary" नहीं होती। Companies आमतौर पर तीन में से एक तरीका अपनाती हैं:
- **Location-based pay:** band आपके देश के हिसाब से adjust होता है। यह सबसे common है।
- **Regional bands:** APAC या EMEA जैसे region के लिए एक band।
- **Global pay:** आप कहीं भी रहें, band वही। कम common है, और मिल जाए तो attractive है।

तो India से एक remote role Indian product-company offers से काफ़ी ऊपर pay कर सकता है, या उनसे बहुत ज़्यादा नहीं। किसी भी तरफ़ मान कर न चलें। पता करें।

### Range कैसे research करें
1. **Recruiter से जल्दी पूछें:** "What range is budgeted for this role, for someone based in India?"
2. **Posted ranges पढ़ें।** कुछ जगहों पर अब job ads में range देना ज़रूरी है। भले ही आपकी pay location-adjusted हो, range दिखाती है कि company role को कितनी value देती है।
3. **Salary-data sites use करें** जिनमें self-reported pay हो, company, level और location से filter करके। अकेले data points पर भरोसा न करें।
4. **India में बैठे उन engineers से पूछें जो foreign companies के लिए remotely काम करते हैं**, communities में या अपने referrers के ज़रिए।
5. **अपने alternatives जानें।** Tier C offers आपका walk-away number तय करते हैं।

किसी भी pay वाली बातचीत से पहले तीन numbers लिख लें: **walk-away**, **target** और **stretch**।

### "What are your salary expectations?" का जवाब
कोशिश करें कि पहला number आप न बोलें। अगर बोलना ही पड़े, तो एक researched range दें जिसका निचला सिरा आपका target हो, walk-away नहीं।

:::interview[What are your salary expectations?]
नीचे की lines English में ही बोलें; हर situation के लिए एक line है।

**पहले, विनम्रता से टालें:** "I'd like to understand the scope of the role first. Could you share the range budgeted for it?"

**अगर वे range बताएँ:** "Thanks, that's helpful. Based on what I know so far, I'd expect to be in the upper part of that range, given my experience shipping LLM systems with measured eval results."

**अगर वे number पर अड़े रहें:** "From my research on remote AI engineering roles at similar companies, I'm looking at [range in their currency]. I'm flexible on how that's split across base, equity and benefits."

**अगर कोई Indian recruiter आपका current CTC पूछे:** "My current CTC is [X]. My expectation is based on this role's scope and the market for AI engineers rather than a percentage hike, so I'm targeting [range]."
:::

अपनी current pay कभी गलत न बताएँ। Background checks में अक्सर payslips माँगी जाती हैं।

इस video के examples US पर focused हैं। Principles यहाँ भी लागू होते हैं (शालीन रहें, पहला number बोलने से बचें, offer उन्हें करने दें, अगर बोलना ही पड़े तो ऊँचा anchor करें)। Current-CTC वाला सवाल India-specific हिस्सा है।

::video{id="tOItNxOu0bs" title="What Are Your Salary Expectations? — Jeff H Sipe (Practice Interviews)"}

### Offer evaluate करना

| Component | क्या check करें |
|---|---|
| Base | Currency, gross या net, कितनी बार pay मिलती है, और आपको pay कौन करता है (company, employer of record, या कोई payments platform) |
| Bonus | Target percentage; guaranteed या discretionary |
| Equity | Options या RSUs; vesting (एक साल के cliff के साथ चार साल common है); strike price; क्या contractors या EOR employees को यह सच में मिल सकती है; छोड़ने के बाद exercise window। Early startups में इसकी value को अनिश्चित मानें |
| Benefits | Health insurance (और क्या family covered है), जहाँ लागू हो वहाँ PF और gratuity, paid leave, equipment और internet allowance, learning budget |
| Working terms | ज़रूरी overlap hours, on-call, दोनों तरफ़ का notice period |
| Contract terms | IP assignment, non-compete या non-solicit clauses, termination की शर्तें |

### Employee, EOR या contractor
जिन foreign companies की Indian entity नहीं है, वे आमतौर पर आपको दो में से एक तरीके से hire करती हैं।

**Employer of record (EOR).** एक third-party company foreign company की तरफ़ से India में आपको legally employ करती है। यह rupee payroll चलाती है, tax at source (TDS) काटती है, जहाँ लागू हों वहाँ PF जैसे statutory items handle करती है, और payslips देती है। रोज़मर्रा में, आप foreign company के लिए team के किसी भी दूसरे member की तरह काम करते हैं।

**Contractor.** आप एक services agreement sign करते हैं और company को invoice करते हैं, आमतौर पर हर महीने, कभी-कभी किसी payments platform के ज़रिए। आपको foreign currency में pay मिलती है, जिसे आपका bank rupees में convert करता है। आमतौर पर कोई आपके लिए tax नहीं काटता, इसलिए advance tax आप खुद भरते हैं। जब तक negotiate न हो, कोई PF, gratuity या insurance नहीं, और contract खत्म करना आसान होता है।

| | Employee (Indian entity) | EOR | Contractor |
|---|---|---|---|
| आपको legally कौन employ करता है | Company की Indian entity | EOR provider | कोई नहीं; आप एक service देते हैं |
| Tax | Employer TDS काटता है | EOR TDS काटता है | आप advance tax भरते हैं; CA से पूछें कि professionals के लिए presumptive scheme लागू होती है या नहीं |
| Payslips, Form 16 | हाँ | हाँ | नहीं; आप invoices और bank remittance records रखते हैं |
| Benefits | Company policy और statutory | Statutory, और company जो जोड़े | Negotiate न हो तो कुछ नहीं |
| Stability | सबसे ज़्यादा | ज़्यादा | सबसे कम; termination clause पढ़ें |
| Currency | Rupees | आमतौर पर rupees | आमतौर पर USD या EUR, जिसे आपका bank convert करता है |

Contractor के तौर पर, मोटे तौर पर:
- **Foreign income India में taxable है** अगर आप Indian tax resident हैं।
- **GST** एक turnover threshold के ऊपर relevant हो सकता है। Services के exports को special treatment मिलता है, लेकिन शर्तों के साथ। CA के पास ले जाने वाला सवाल ठीक यही है।
- **हर inward remittance का proof रखें।** हर foreign payment के लिए bank एक certificate या advice देता है। आपको ये records चाहिए होंगे।
- **Forex costs जुड़ते जाते हैं।** Banks और platforms exchange rate पर margin और fees लेते हैं। हर payment पर छोटा सा percentage भी साल भर में बड़ा हो जाता है, इसलिए advertised rate नहीं, बल्कि हर dollar पर असल में मिलने वाले rupees compare करें।

:::warning[बराबर चीज़ों की तुलना करें]
Contractor के USD figure को सीधे Indian CTC से compare न करें। उसे convert करें, फिर वह घटाएँ जो अब आपको खुद देना पड़ेगा: health insurance, PF की जगह retirement savings, unpaid leave, accounting fees और forex costs। उसके बाद ही compare करें।
:::

## Postings और processes में red flags

ये दिखें तो पीछे हट जाएँ, या कम से कम धीमे होकर verify करें:
- **पैसे की कोई भी माँग:** training fees, equipment deposits, "verification" charges।
- **बिना असली interview के offer**, या interviews सिर्फ़ chat apps पर।
- **Aadhaar, PAN या bank details की माँग**, किसी verifiable company email address से written offer आने से पहले।
- **Product work जैसे दिखने वाले take-homes:** unpaid, लगभग 4–6 घंटे से लंबे, या "build our MVP"।
- **Vague या आपस में टकराता role:** "AI ninja", पंद्रह असंबंधित technologies, या "10 years of LLM experience"।
- **"Remote" जो असल में remote नहीं:** नियमित office days, या US Pacific hours से पूरा overlap जिसका posting में ज़िक्र नहीं।
- **Full-time role के लिए pay सिर्फ़ crypto में, या सिर्फ़ equity**।
- **महीनों तक एक ही role की बार-बार reposting**, या LinkedIn पर साफ़ दिखता high turnover।
- **Employing entity साफ़ नहीं**, या offer के बाद बदलती contract terms।
- **दबाव वाले तरीके** जैसे "accept within 24 hours"।

Final round से पहले, दस minutes due diligence पर लगाएँ: product, LinkedIn पर employee count और tenure, recent funding या news, employee reviews, और हो सके तो किसी current engineer से छोटी सी बातचीत।

## खुद को जाँचें

:::question[Remote-international AI roles कहाँ मिलते हैं, और "Remote (US)" का आमतौर पर क्या मतलब होता है?]
Company career pages (ATS-hosted job pages समेत), curated remote boards, LinkedIn alerts और hiring-manager posts, referrals, और communities जैसे AI engineering groups, open-source projects और "Who is hiring?" threads। "Remote (US)" का मतलब लगभग हमेशा होता है कि US work authorization चाहिए, इसलिए मैं "anywhere", "APAC", "India", "contractor" या EOR का ज़िक्र ढूँढता हूँ, और time-zone overlap check करता हूँ।
:::

:::question[जिस company को आप target कर रहे हैं, वहाँ के एक engineer को connection note लिखिए।]
लगभग 200 characters: "Hi [Name], I'm an AI engineer (RAG, evals, voice AI) applying for [Role] at [Company]. [One genuine line about their work.] Could I ask you two quick questions about the team?" उनके accept करने के बाद, मैं job ID के साथ ask भेजता हूँ, दो requirement-to-evidence matches, अपना resume और paste करने के लिए तैयार तीन-line summary।
:::

:::question[बेईमानी किए बिना resume कैसे tailor करते हैं?]
Master resume में सिर्फ़ सच्चे, defend करने लायक facts होते हैं। हर job के लिए मैं job description के keywords को असली evidence से map करता हूँ, bullets और skills का order बदलता हूँ ताकि सबसे relevant पहले आएँ, और profile का आखिरी वाक्य adjust करता हूँ। मैं कभी ऐसा skill या number नहीं जोड़ता जिसे तीन follow-ups तक defend न कर सकूँ। Gaps को मिलते-जुलते experience के तौर पर mention करता हूँ, या role छोड़ देता हूँ।
:::

:::question[Resume ATS-friendly किससे बनता है, और इसे test कैसे करते हैं?]
Single column, standard headings, text-based PDF, titles और dates एक line में, acronyms एक बार पूरे लिखे हुए, URLs पूरे लिखे हुए, और कोई tables, text boxes, icons, skill bars या keyword stuffing नहीं। Test करने के लिए, मैं PDF का सारा text select करके plain-text editor में paste करता हूँ। अगर वह गड़बड़ है या क्रम बिगड़ा है, तो ATS को भी वैसा ही दिखता है।
:::

:::question[आपके weekly application targets क्या हैं, और कैसे पता चलता है कि funnel कहाँ टूटा है?]
सुझाव के तौर पर: W10–W13 में हर हफ़्ते लगभग 5 tailored applications और 2 referral asks, फिर W14 से लगभग 10 और 3। कम replies का मतलब upstream problem (targeting, resume का ऊपरी एक-तिहाई हिस्सा, keyword fit)। बिना loops के screens का मतलब intro, छोड़ने की वजह या salary handling। बिना offers के loops का मतलब हर rejection का debrief करके उसे plan में डालना।
:::

:::question[Recruiter पूछता है, "What are your salary expectations?" जवाब दीजिए।]
"I'd like to understand the scope first. Could you share the range budgeted for this role?" अगर वे range बताएँ, तो मैं ऊपरी हिस्से का target रखता हूँ, एक वजह के साथ। अगर वे अड़े रहें, तो मैं उनकी currency में एक researched range देता हूँ जिसका निचला सिरा मेरा target है, और कहता हूँ कि base, equity और benefits के mix पर मैं flexible हूँ। अगर current CTC पूछा जाए, तो मैं सच बताता हूँ और कहता हूँ कि मेरी expectation role और market पर based है, percentage hike पर नहीं।
:::

:::question[Employer of record (EOR) और contractor arrangement में क्या फ़र्क है?]
EOR में, एक third-party company foreign company के लिए मुझे India में legally employ करती है। यह rupee payroll चलाती है, TDS काटती है, statutory items handle करती है और payslips देती है। Contractor के तौर पर मैं company को invoice करता हूँ, foreign currency में pay पाता हूँ, advance tax खुद भरता हूँ, GST वाले सवाल CA के साथ handle करता हूँ, और negotiate न हो तो कोई statutory benefits नहीं मिलते। इसलिए contractor figure को इन costs को घटाने के बाद ही compare करना चाहिए।
:::

:::question[Job posting या hiring process में पाँच red flags बताइए।]
पैसे की कोई भी माँग; बिना असली interview के offer, या interviews सिर्फ़ chat apps पर; written offer से पहले Aadhaar, PAN या bank details की माँग; लंबे unpaid take-homes जो असली product work जैसे दिखें; vague या आपस में टकराती requirements; pay सिर्फ़ crypto में; employing entity साफ़ न होना; और एक दिन के अंदर accept करने का दबाव।
:::
