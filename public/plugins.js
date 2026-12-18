// Loads enabled plugins/integrations configured in Admin → Plugins.
// Only public IDs are exposed by /api/public-config.
(function () {
  function loadScript(src, attrs) {
    const s = document.createElement('script');
    s.src = src; s.async = true;
    Object.entries(attrs || {}).forEach(([k, v]) => s.setAttribute(k, v));
    document.head.appendChild(s);
    return s;
  }

  fetch('/api/public-config').then((r) => r.json()).then(({ plugins }) => {
    if (!plugins) return;

    // Google Analytics 4 + Google Ads share gtag.js
    const gtagId = plugins.analytics?.measurementId || plugins.googleAds?.conversionId;
    if (gtagId) {
      loadScript('https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(gtagId));
      window.dataLayer = window.dataLayer || [];
      window.gtag = function () { window.dataLayer.push(arguments); };
      window.gtag('js', new Date());
      if (plugins.analytics?.measurementId) window.gtag('config', plugins.analytics.measurementId);
      if (plugins.googleAds?.conversionId) window.gtag('config', plugins.googleAds.conversionId);
      window.digiTrackLead = function () {
        if (plugins.googleAds?.conversionId && plugins.googleAds?.conversionLabel) {
          window.gtag('event', 'conversion', {
            send_to: plugins.googleAds.conversionId + '/' + plugins.googleAds.conversionLabel,
          });
        }
        if (window.fbq) window.fbq('track', 'Lead');
      };
    } else {
      window.digiTrackLead = function () { if (window.fbq) window.fbq('track', 'Lead'); };
    }

    // Meta Pixel
    if (plugins.metaPixel?.pixelId) {
      window.fbq = window.fbq || function () {
        (window.fbq.queue = window.fbq.queue || []).push(arguments);
      };
      loadScript('https://connect.facebook.net/en_US/fbevents.js');
      window.fbq('init', plugins.metaPixel.pixelId);
      window.fbq('track', 'PageView');
    }

    // Google AdSense
    if (plugins.adsense?.publisherId) {
      loadScript('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' +
        encodeURIComponent(plugins.adsense.publisherId), { crossorigin: 'anonymous' });
      document.querySelectorAll('.adsbygoogle').forEach(() => {
        (window.adsbygoogle = window.adsbygoogle || []).push({});
      });
    }

    // Search Console verification
    if (plugins.searchConsole?.verification) {
      const meta = document.createElement('meta');
      meta.name = 'google-site-verification';
      meta.content = plugins.searchConsole.verification;
      document.head.appendChild(meta);
    }

    // WhatsApp chat button
    if (plugins.whatsapp?.number) {
      const a = document.createElement('a');
      a.href = 'https://wa.me/' + plugins.whatsapp.number +
        '?text=' + encodeURIComponent(plugins.whatsapp.message || 'Hi Digiirada!');
      a.target = '_blank'; a.rel = 'noopener';
      a.textContent = '💬 Chat on WhatsApp';
      a.setAttribute('aria-label', 'Chat on WhatsApp');
      a.style.cssText = 'position:fixed;right:18px;bottom:18px;z-index:90;background:#25d366;color:#fff;' +
        'font-weight:800;padding:13px 20px;border-radius:999px;box-shadow:0 12px 30px rgba(0,0,0,.35);text-decoration:none';
      document.body.appendChild(a);
    }

    // Cookie banner
    if (plugins.cookieBanner && !localStorage.getItem('digi_cookies_ok')) {
      const bar = document.createElement('div');
      bar.style.cssText = 'position:fixed;left:16px;right:16px;bottom:16px;z-index:95;background:#0d3549;' +
        'border:1px solid rgba(255,255,255,.18);border-radius:16px;padding:16px 20px;display:flex;gap:16px;' +
        'align-items:center;justify-content:space-between;flex-wrap:wrap;box-shadow:0 20px 50px rgba(0,0,0,.4)';
      bar.innerHTML = '<span style="max-width:640px"></span>';
      bar.querySelector('span').textContent = plugins.cookieBanner.text;
      const btn = document.createElement('button');
      btn.textContent = 'Accept';
      btn.style.cssText = 'background:#ffd23f;color:#111;font-weight:800;border:0;padding:10px 22px;border-radius:999px;cursor:pointer';
      btn.onclick = () => { localStorage.setItem('digi_cookies_ok', '1'); bar.remove(); };
      bar.appendChild(btn);
      document.body.appendChild(bar);
    }

    // Admin-added custom code (chat widgets, etc.)
    if (plugins.customCode?.head) {
      const wrap = document.createElement('div');
      wrap.innerHTML = plugins.customCode.head;
      [...wrap.childNodes].forEach((n) => document.head.appendChild(n));
    }
    if (plugins.customCode?.body) {
      const wrap = document.createElement('div');
      wrap.innerHTML = plugins.customCode.body;
      [...wrap.childNodes].forEach((n) => document.body.appendChild(n));
    }
  }).catch(() => {});
})();
