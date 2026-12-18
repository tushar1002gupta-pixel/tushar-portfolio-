# Digiirada Website — Full Website with Blog, Users & Plugins (Free to Host)

A complete from-scratch website (no WordPress) for **Digiirada**, Delhi NCR:

## What’s inside
- **Homepage** — services (SEO, Google Ads, Meta Ads, Local SEO), industries,
  process, about/founder, daily Reels, latest blog posts, free-audit lead form, newsletter
- **Blog** — `/blog` listing + `/blog/:slug` article pages, server-rendered for SEO,
  with schema.org, dynamic sitemap. 3 starter articles are seeded automatically.
- **Admin panel** — `/admin`
  - **Block editor**: heading, paragraph, list, image, quote, button, divider blocks;
    reorder, preview, draft / submit-for-review / publish, SEO title & description
  - **Users & access (roles)**:
    - **Admin** — everything
    - **Editor** — write & publish any post, view leads/subscribers
    - **Author** — write own drafts, submit for review (cannot publish)
    - Admin creates a writer account in one click; a temporary password is generated
      to share privately; the writer changes it after first login
  - **Leads** — every free-audit enquiry, with reply-by-email
  - **Subscribers** — newsletter list + CSV export for any email tool
  - **Plugins & Integrations** — turn on/off and paste IDs, live instantly:
    Google Analytics 4 · Meta Pixel · Google Ads conversion tracking ·
    Google AdSense (blog ads) · Email-marketing sync (webhook to
    Mailchimp/Brevo/ConvertKit/Zapier/Make) · WhatsApp chat button ·
    Cookie banner · Search Console verification · Custom code (chat widgets etc.)
- **Backend** — Node.js + Express API with session login, hashed passwords,
  role checks, validation, honeypot + rate limiting
- **Database** — Neon PostgreSQL (free) in production; local JSON in development

## Run on your computer
```bash
npm install
ADMIN_TOKEN=my-setup-key npm start
# Website: http://localhost:3000   Admin: http://localhost:3000/admin
# First visit to /admin asks for the setup key to create your admin account.
```

## Put it live for ₹0
Three free accounts, all in **your** name so you own everything: GitHub (code),
Neon (database), Render (hosting). No card needed.

1. **GitHub** — create a private repo `digiirada-website` and upload this folder
   (not `node_modules/`, `data/` or any `.env`).
2. **Neon** (neon.tech) — create project `digiirada`, copy the connection string.
3. **Render** (render.com) — New → Blueprint → pick the repo. `render.yaml` is read
   automatically. Paste the Neon string as `DATABASE_URL`. `ADMIN_TOKEN` and
   `SESSION_SECRET` are generated for you — copy `ADMIN_TOKEN` from
   Render → Environment; you need it once for first admin setup.
4. Open `https://your-site.onrender.com/admin`, enter the setup key, create your
   admin account. Done — blog, users and plugins are live.
5. Set `SITE_URL` in Render to your live URL (for sitemap/canonical links).

> Free Render services sleep after ~15 idle minutes and take ~1 minute to wake.
> That is the ₹0 trade-off; upgrading the same service later removes sleep.

## Giving a writer access
Admin → **Users & Access** → name + email + role **Author** → *Give access*.
Share the temporary password privately. They log in at `/admin`, write with the
block editor, and submit for review. You (or an Editor) publish from Blog Posts.

## Connecting ads & email marketing
Admin → **Plugins & Integrations**:
- Paste your GA4 / Meta Pixel / Google Ads IDs to track leads as conversions.
- AdSense: paste publisher + slot IDs; ads appear inside blog articles.
- Email: paste your email tool’s webhook URL; new subscribers sync automatically.
  Or download the subscriber CSV anytime and import it manually.
- WhatsApp: add your number to show a chat button on every page.

## Replacing the WordPress site
Keep https://digiirada.wordpress.com/ live until this site is deployed and tested,
then point your Instagram bio link to the new address. Nothing is deleted.

## Add the site to Google Search Console (GSC)
Do this after the site is live on its final URL:
1. Go to search.google.com/search-console and sign in with your Google account.
2. Add property → **URL prefix** → paste your live URL (e.g. https://digiirada.onrender.com/).
3. Choose the **HTML tag** verification method and copy only the code inside
   `content="..."`.
4. In your website Admin → **Plugins & Integrations** → **Google Search Console**:
   turn it ON, paste the code, Save. (It is injected into the homepage HTML
   server-side, so Google can read it.)
5. Back in Search Console, click **Verify**.
6. Then go to **Sitemaps** (left menu), enter `sitemap.xml`, and Submit.
   Your sitemap updates automatically whenever a blog post is published.
7. Use **URL Inspection** → paste your homepage and blog URLs → **Request indexing**
   for the most important pages.
8. When you later buy a custom domain, add it as a new property and repeat —
   or use a Domain property with DNS verification.
