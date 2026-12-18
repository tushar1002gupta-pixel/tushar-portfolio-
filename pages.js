// Service and author pages. Plain, specific copy: no invented results,
// no prices we have not agreed to publish, no stock marketing phrases.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

function faq(items) {
  return `<h2>Questions owners ask us</h2>` + items.map(([q, a]) =>
    `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('\n');
}

function cta() {
  return `<div class="post-cta"><h2>Start with a free audit</h2>
  <p>We look at your website, your Google presence and any ads you are running, then tell you what we would fix first and what it would cost. No obligation to hire us after.</p>
  <a class="btn" href="/#contact">Get my free audit</a></div>`;
}

const services = {
  'local-seo-delhi': {
    title: 'Local SEO Services in Delhi NCR — Digiirada',
    description: 'Local SEO for Delhi NCR clinics, coaching centres, showrooms and service businesses: Google Business Profile, Maps ranking, reviews and local pages. Founder-led, transparent reporting.',
    h1: 'Local SEO services in Delhi NCR',
    body: `
<p class="lead">When someone in your area searches "dentist near me" or "coaching centre in Laxmi Nagar", Google shows a map with three businesses. Local SEO is the work of getting your business into those three, and keeping it there.</p>
<h2>What decides who shows on the map</h2>
<p>Google says local results rest on three things: relevance (does your profile match the search), distance (how far the searcher is from you), and prominence (how well known and reviewed you are). You cannot change distance. The other two respond to steady work.</p>
<h2>What we actually do</h2>
<ul>
<li>Fix the Business Profile first: correct primary category, services listed one by one, hours, photos of the real premises, and a map pin checked against the actual building entrance. In Delhi, pins regularly land on the wrong block.</li>
<li>Clean up duplicate and old listings. A second profile with an old phone number splits your reviews and confuses Google.</li>
<li>Build a review habit you can keep: asking at the right moment, replying to every review, and never buying reviews. Bought reviews get profiles suspended.</li>
<li>Write location and service pages that say where you are, what you charge where possible, and when you are open, in plain text a search engine can read.</li>
<li>Check the listings Delhi customers also use, such as JustDial and Practo for clinics, so your name, address and phone number match everywhere.</li>
</ul>
<h2>Who this is for</h2>
<p>Dental and medical clinics, coaching institutes, retail showrooms, interior designers, real estate offices and consultants across Delhi, Noida, Gurugram, Ghaziabad and Faridabad. If most of your customers come from within a few kilometres, this is usually the first thing worth fixing, before ads.</p>
<h2>What it cannot do</h2>
<p>Local SEO will not put a Karol Bagh shop in front of a searcher in Rohini. Distance is real. It also takes weeks, not days: profile changes and new reviews need time to register. Anyone promising the top map spot in a week is guessing or breaking rules that get profiles suspended.</p>
${faq([
  ['How long before we see movement on Maps?', 'Profile fixes often show within two to four weeks. Review growth and local pages take longer, usually two to three months before the change is obvious in calls and direction requests.'],
  ['Do we need a website for local SEO?', 'No, a complete Business Profile can rank on its own. A website helps because it gives Google more to read about your services, and it gives customers somewhere to land besides a phone number.'],
  ['Can you guarantee the top three?', 'No, and you should be careful with anyone who does. We report the numbers that matter: calls, direction requests, profile views and the searches that produced them, every month.'],
])}
<p>Related reading: <a href="/blog">our blog</a> covers Maps problems, Business Profile costs and AI search for local businesses in more detail.</p>
${cta()}`,
  },
  'google-ads-management': {
    title: 'Google Ads Management for Delhi NCR Businesses — Digiirada',
    description: 'Google Search Ads management for clinics, coaching centres, real estate and local services in Delhi NCR. Conversion tracking first, location guardrails, monthly cost-per-lead reporting.',
    h1: 'Google Ads management',
    body: `
<p class="lead">Google Ads puts you in front of people who are already searching for what you sell. It also spends money quickly when the setup is loose. Our job is the setup, the guardrails and the weekly pruning.</p>
<h2>How a campaign starts</h2>
<p>Tracking comes before spend. We set up conversion tracking for calls, form submissions and WhatsApp clicks, and test each one, because optimising without conversion data is guessing. Then campaigns are split by service and area, so a dental clinic can see what implant searches cost separately from cleaning searches, and Dwarka separately from Gurugram.</p>
<h2>What we watch every week</h2>
<ul>
<li>Search terms. The actual phrases that triggered your ads, with irrelevant ones added as negative keywords. This is where most wasted spend hides.</li>
<li>Location reports. Ads shown outside the area you serve get cut, however cheap the clicks look.</li>
<li>Cost per lead by campaign, not just clicks. A cheap click that never calls is expensive.</li>
<li>Landing pages. If the page does not answer the search in the first screen, we say so and fix the page before raising the budget.</li>
</ul>
<h2>About automated campaigns</h2>
<p>Google now pushes AI Max and Performance Max hard. They can work, but they widen matching beyond your keyword list, and on a small local budget that widening often means paying for searches from the wrong city or the wrong intent. We use automation where the data supports it, with location and brand guardrails, and we test changes as experiments instead of switching everything at once.</p>
<h2>Budgets, honestly</h2>
<p>There is no universal minimum. A neighbourhood clinic and a real estate project live in different auctions. What matters is whether the budget buys enough clicks to learn from: a campaign getting five clicks a day cannot tell you much. In the free audit we estimate click costs for your services and area and tell you plainly if your budget is too small to test.</p>
${faq([
  ['Do you charge a percentage of ad spend?', 'Our fee depends on the number of campaigns and the work involved. We quote it as a flat monthly figure before starting, so the fee does not grow just because your budget does.'],
  ['Who owns the ad account?', 'You do. The account is created under your business, you keep admin access, and the data stays with you if we stop working together.'],
  ['How soon do leads start?', 'Ads can show the same day they are approved. Judging whether they are profitable takes longer: usually two to four weeks of data before cost per lead settles into a range we can trust.'],
])}
${cta()}`,
  },
  'meta-ads-management': {
    title: 'Meta Ads Management (Facebook & Instagram) — Digiirada',
    description: 'Facebook and Instagram ads for Delhi NCR businesses: lead ads, click-to-WhatsApp campaigns, admission-season and offer campaigns, with creative review and cost-per-lead reporting.',
    h1: 'Meta Ads management',
    body: `
<p class="lead">Meta ads reach people who are not searching yet: a parent scrolling Instagram in May, thinking about coaching admissions; a homeowner saving interior photos months before renovating. The ad creates the enquiry that Google would never see.</p>
<h2>Formats we run</h2>
<ul>
<li>Click-to-WhatsApp ads, for businesses where the conversation is the sale. We set up the opening message, the questions your team asks first, and a way to record which chats became customers.</li>
<li>Lead ads with instant forms, where a name and phone number inside Instagram beats sending people to a slow website.</li>
<li>Traffic and remarketing campaigns for people who visited your site or profile and did not enquire.</li>
<li>Seasonal campaigns timed to admission cycles, wedding season, festive retail and property launches.</li>
</ul>
<h2>Creative is the targeting now</h2>
<p>Meta's automation finds audiences on its own; what you control is the ad itself. A real photo of your clinic, classroom or showroom usually beats a stock image, because local customers check whether the place looks real. Meta can now generate video from still photos inside Ads Manager. We use it where it helps and reject output that misrepresents your premises or offer.</p>
<h2>What we report</h2>
<p>Cost per lead by campaign and by ad, lead quality notes from your team where you share them, and how many leads were contactable. A campaign producing cheap leads nobody can reach is not working, whatever the dashboard says.</p>
<h2>Limits worth knowing</h2>
<p>Meta leads are colder than Google leads. People were interrupted, not searching, so follow-up speed matters more: a WhatsApp reply in five minutes converts differently from one the next morning. If nobody on your team can reply during the day, we will tell you to fix that before spending.</p>
${faq([
  ['Facebook or Instagram?', 'Both run through the same Ads Manager, and we usually let placements decide. Coaching and interiors skew Instagram; clinics and local services often get cheaper leads from Facebook. The data settles it within the first month.'],
  ['Do you make the ad creatives?', 'Yes: static designs, captions and short video edits from your photos and footage. If you have no usable photos, we tell you what to shoot on a phone before we start.'],
  ['What budget do we need to test?', 'Enough to get a few leads a day for two weeks, so we can compare ads properly. The audit estimates this for your category instead of quoting a generic figure.'],
])}
${cta()}`,
  },
  'seo-services': {
    title: 'SEO Services in Delhi NCR — Digiirada',
    description: 'SEO for Delhi NCR businesses: technical fixes, service and location pages, content that answers real customer questions, and Search Console reporting you can read.',
    h1: 'SEO services',
    body: `
<p class="lead">SEO is the slow channel. It will not fill next week with enquiries. Done properly, it lowers what each enquiry costs you over time, because the pages keep working after the ads stop.</p>
<h2>Where we start</h2>
<p>With the technical basics most small sites get wrong: pages Google cannot index, duplicate titles, slow mobile loading, missing descriptions, and service pages that do not exist. Then we look at what your customers actually search, including the cost and comparison questions owners ask before hiring anyone.</p>
<h2>Content we write</h2>
<p>Service pages for each thing you sell, location pages where you genuinely serve the area, and articles answering specific questions: what a treatment costs, how long a course takes, what a budget buys. Every statistic carries its source. We do not publish mass-produced articles, and we do not rewrite competitor pages. Google has been clear that this kind of content is what its systems try to demote.</p>
<h2>AI search is part of SEO now</h2>
<p>Google's AI Overviews and AI Mode cite pages that are indexed, clearly written and specific. ChatGPT search has its own crawler that some sites block by accident. We check eligibility for both as part of the audit, and we measure AI visibility in Search Console's AI report rather than guessing.</p>
<h2>Reporting</h2>
<p>Monthly, in plain language: which pages Google showed, which searches brought clicks, what moved, what we did, and what happens next. If a page is not working after a fair test, we say so and change it or drop it.</p>
${faq([
  ['How long does SEO take?', 'Technical fixes can show in weeks. Ranking for competitive service terms usually takes three to six months of steady work, longer if the site is new. Anyone promising page one in thirty days is selling something else.'],
  ['Do you guarantee rankings?', 'No. Google does not sell rankings and neither do we. We commit to the work, the reporting and honest timelines.'],
  ['We already have a website. Can you work on it?', 'Usually yes, including WordPress sites. If the site itself is the problem, we will show you why before suggesting a rebuild.'],
])}
${cta()}`,
  },
};

const author = {
  title: 'About Tushar Gupta — Founder, Digiirada',
  description: 'Tushar Gupta founded Digiirada, a Delhi NCR digital marketing agency for SEO, Google Ads, Meta Ads and local search. Google Skillshop and HubSpot Academy certified.',
  h1: 'About Tushar Gupta',
  body: `
<p class="lead">Tushar Gupta is the founder of Digiirada, a digital marketing agency working with clinics, coaching centres, retail businesses, real estate, interior designers and consultants across Delhi NCR.</p>
<p>He holds certifications from Google Skillshop and HubSpot Academy, and runs the agency founder-led: the person who plans your campaigns is the person who reports on them. Digiirada also publishes daily digital marketing lessons on Instagram at <a href="https://www.instagram.com/digiirada/" target="_blank" rel="noopener">@digiirada</a>, covering SEO, Google Ads, Meta Ads and AI search in plain language.</p>
<h2>How Digiirada works</h2>
<ul>
<li>No fluff: reports show cost per lead and what changed, not vanity metrics.</li>
<li>Local first: most clients win customers within a few kilometres, so Maps, reviews and area pages come before national ambitions.</li>
<li>Accounts stay yours: ad accounts, analytics and Search Console are set up under your business.</li>
</ul>
<p>Articles on this site are written or reviewed by Tushar. Where a number comes from somewhere else, the source is named in the article. Where we do not know something yet, the article says so.</p>
${cta()}`,
};

module.exports = { services, author };
