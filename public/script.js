// Digiirada frontend behaviour
document.getElementById('year').textContent = new Date().getFullYear();

// Mobile menu
const menuBtn = document.getElementById('menuBtn');
const navLinks = document.getElementById('navLinks');
menuBtn.addEventListener('click', () => {
  const open = navLinks.classList.toggle('open');
  menuBtn.setAttribute('aria-expanded', open);
});
navLinks.addEventListener('click', () => navLinks.classList.remove('open'));

// Reveal-on-scroll animation
const observer = new IntersectionObserver((entries) => {
  entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('visible'); observer.unobserve(e.target); } });
}, { threshold: 0.12 });
document.querySelectorAll('.reveal').forEach((el) => observer.observe(el));

// Service cards pre-select the service in the contact form
const serviceSelect = document.getElementById('serviceSelect');
document.querySelectorAll('[data-service]').forEach((link) => {
  link.addEventListener('click', () => { serviceSelect.value = link.dataset.service; });
});

async function submitForm(form, url, successFallback) {
  const msg = form.querySelector('.form-msg');
  const button = form.querySelector('button[type="submit"]');
  const data = Object.fromEntries(new FormData(form).entries());
  msg.className = 'form-msg';
  msg.textContent = 'Sending…';
  button.disabled = true;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    const result = await res.json().catch(() => ({}));
    if (!res.ok || !result.ok) throw new Error(result.error || 'Something went wrong. Please try again.');
    msg.className = 'form-msg ok';
    msg.textContent = '✓ ' + (result.message || successFallback);
    if (window.digiTrackLead) window.digiTrackLead();
    form.reset();
  } catch (err) {
    msg.className = 'form-msg err';
    msg.textContent = err.message + ' You can also DM @digiirada on Instagram.';
  } finally {
    button.disabled = false;
  }
}

document.getElementById('leadForm').addEventListener('submit', (e) => {
  e.preventDefault();
  submitForm(e.target, '/api/leads', 'Thanks! We will reply within 1 working day.');
});
document.getElementById('newsletterForm').addEventListener('submit', (e) => {
  e.preventDefault();
  submitForm(e.target, '/api/newsletter', 'You are in!');
});

// Latest blog posts on the homepage
fetch('/api/posts').then((r) => r.json()).then(({ posts }) => {
  const box = document.getElementById('latestPosts');
  if (!box || !posts || !posts.length) return;
  const escHtml = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  box.innerHTML = posts.slice(0, 3).map((post) =>
    `<a class="reel reveal visible" href="/blog/${escHtml(post.slug)}"><span>${escHtml(post.category)}</span>` +
    `<strong>${escHtml(post.title)}</strong><small>Read article →</small></a>`).join('');
}).catch(() => {});
