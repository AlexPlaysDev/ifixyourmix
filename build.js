// Fills src/template.html with content/home.json and writes the site to _site/.
const fs = require('fs');
const data = JSON.parse(fs.readFileSync('content/home.json', 'utf8'));

const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// Uploaded images are saved as /images/x.jpg; make them relative for project sites.
const clean = (v) => String(v ?? '').replace(/^\/images\//, 'images/');

const fill = (tpl, obj) =>
  tpl
    .replace(/\{\{#(\w+)\}\}([\s\S]*?)\{\{\/\1\}\}/g, (_, key, inner) => (obj[key] || []).map((item) => fill(inner, item)).join(''))
    .replace(/\{\{\?(\w+)\}\}([\s\S]*?)\{\{\/\?\1\}\}/g, (_, key, inner) => (obj[key] ? fill(inner, obj) : ''))
    .replace(/\{\{\^(\w+)\}\}([\s\S]*?)\{\{\/\^\1\}\}/g, (_, key, inner) => (obj[key] ? '' : fill(inner, obj)))
    .replace(/\{\{&(\w+)\}\}/g, (_, key) => String(obj[key] ?? ''))
    .replace(/\{\{nl:(\w+)\}\}/g, (_, key) => esc(obj[key]).replace(/\n/g, '<br />\n'))
    .replace(/\{\{(\w+)\}\}/g, (_, key) => esc(clean(obj[key])));

fs.rmSync('_site', { recursive: true, force: true });
fs.mkdirSync('_site');
for (const dir of ['assets', 'images', 'admin', 'audio', 'video', 'static', 'mixer', 'visualizer', 'storyimages']) {
  if (fs.existsSync(dir)) fs.cpSync(dir, `_site/${dir}`, { recursive: true });
}
// Demo pages that came with the template are not published.
const unpublished = new Set(['build.js', 'elements.html', 'generic.html', 'landing.html']);
for (const file of fs.readdirSync('.')) {
  if (!unpublished.has(file) && /\.(html|js|css|png|jpe?g|svg|mp3|wav|m4a|mp4)$/i.test(file)) fs.copyFileSync(file, `_site/${file}`);
}
// Show the embedded page only once its file has been uploaded.
if (data.homeEmbed && !fs.existsSync(data.homeEmbed)) data.homeEmbed = '';
// Boxes on the home page: skip pages not uploaded yet, and turn YouTube links into players.
const youtube = (link) => {
  const id = String(link || '').match(/(?:youtu\.be\/|[?&]v=|embed\/|shorts\/)([\w-]{11})/);
  const start = String(link || '').match(/[?&](?:t|start)=(\d+)/);
  return id ? `https://www.youtube-nocookie.com/embed/${id[1]}${start ? `?start=${start[1]}` : ''}` : '';
};
data.panels = (data.panels || [])
  .map((p) => ({ ...p, page: p.page && fs.existsSync(p.page) ? p.page : '', embed: youtube(p.video) }))
  .filter((p) => p.page || p.embed);
// A fresh address on every deploy, so browsers never reuse an old saved copy of an embedded page.
const stamp = Date.now();
data.panels.forEach((p) => { if (p.page) p.page = `${p.page}?v=${stamp}`; });
// A picture chosen for the light part of the header logo shows as a small icon.
if (/\.(png|jpe?g|svg|webp)$/i.test(data.logoLight || '')) {
  data.logoIcon = data.logoLight;
  data.logoLight = '';
}
// Social icons from Font Awesome Free (fontawesome.com), CC BY 4.0: [name, viewBox, path].
const ICONS = {"imdb":["IMDb","0 0 448 512","M89.5 323.6l-35.6 0 0-137.4 35.6 0 0 137.4zm66.6-73.1l9.1-64.3 46.3 0 0 137.4-31 0 0-92.7-13.4 92.7-21.3 0-13-90.7-.1 90.7-31.2 0 0-137.4 46.1 0c.5 8.3 2.8 18.1 4.3 29.4l4.2 34.9zm67.6 73.1l0-137.4 26.6 0c17 0 27 .9 33 2.4 6.1 1.7 10.7 4.2 13.9 7.9 3.1 3.3 5.1 6.6 5.8 12 .9 4.4 1.4 13.1 1.4 26.2l0 48.2c0 12.3-.7 20.5-1.9 24.7-1.1 4.1-3.1 7.4-6 9.7-2.8 2.4-6.4 4.1-10.7 5-4.2 .8-10.6 1.3-19.1 1.3l-43 0zm35.5-113.9l0 89.4c5.1 0 8.3-1 9.4-2.3 1.1-2 1.8-7.6 1.8-16.7l0-53.3c0-6.2-.1-10.2-.7-12-.3-1.8-1.2-3-2.6-4.7-1.4 0-4.1-.4-7.9-.4zm57.3 113.9l0-137.4 34.1 0 0 43.9c2.9-2.4 6.1-4.9 9.5-6.6 3.6-1.5 8.8-2.4 12.8-2.4 4.8 0 8.9 .8 12.3 2.2 3.4 1.5 6 3.5 8 6.2 1.7 2.6 2.7 5.3 3.1 7.8 .4 2.6-.2 8-.2 16.2l0 38.6c0 8.2 .2 14.3-.8 18.4-1.1 4-3.8 7.6-7.8 9.6-4.1 3.9-8.9 5.3-14.6 5.3-4 0-9.2-.9-12.7-2.5-3.5-1.8-6.7-4.5-9.6-8l-2.1 8.7-32 0zm45.1-20.7c.7-1.8 1-6 1-12.5l0-35.4c0-5.6-.3-9.5-1.1-11.2-.7-1.9-3.7-2.7-5.8-2.7-2 0-3.4 .8-4.1 2.3-.6 1.5-1 5.4-1 11.6l0 36.4c0 6.1 .4 10 1.2 11.6 .6 1.7 2.1 2.5 4.1 2.5 2.2 0 4.2-.8 5.7-2.6zM418.4 32c15.7 1.2 28.7 15.2 28.7 31.9l0 384.2c0 16.4-11.9 30.4-28.2 31-.3 0-.5 .9-.8 .9L29.9 480c-.3 0-.6-.9-.8-.1-15.7-1.4-27.9-13.8-29-30.2L0 61.8C1.1 45.9 13.8 33.1 30.3 31.1l387.4 0c.2 0 .5 .9 .7 .9zM30.3 41.3C19 42 10 51 9.3 62.4l0 387.3c.4 5.4 2.7 10.5 6.4 14.3 3.8 3.9 8.8 6.3 14.2 6.7l388.2 0c11.5-1 20.6-11.6 20.6-22.6l0-384.2c0-5.7-2.1-11.3-6-15.5s-9.3-6.8-15-7.2l-387.4 0z"],"instagram":["Instagram","0 0 448 512","M224.3 141a115 115 0 1 0 -.6 230 115 115 0 1 0 .6-230zm-.6 40.4a74.6 74.6 0 1 1 .6 149.2 74.6 74.6 0 1 1 -.6-149.2zm93.4-45.1a26.8 26.8 0 1 1 53.6 0 26.8 26.8 0 1 1 -53.6 0zm129.7 27.2c-1.7-35.9-9.9-67.7-36.2-93.9-26.2-26.2-58-34.4-93.9-36.2-37-2.1-147.9-2.1-184.9 0-35.8 1.7-67.6 9.9-93.9 36.1s-34.4 58-36.2 93.9c-2.1 37-2.1 147.9 0 184.9 1.7 35.9 9.9 67.7 36.2 93.9s58 34.4 93.9 36.2c37 2.1 147.9 2.1 184.9 0 35.9-1.7 67.7-9.9 93.9-36.2 26.2-26.2 34.4-58 36.2-93.9 2.1-37 2.1-147.8 0-184.8zM399 388c-7.8 19.6-22.9 34.7-42.6 42.6-29.5 11.7-99.5 9-132.1 9s-102.7 2.6-132.1-9c-19.6-7.8-34.7-22.9-42.6-42.6-11.7-29.5-9-99.5-9-132.1s-2.6-102.7 9-132.1c7.8-19.6 22.9-34.7 42.6-42.6 29.5-11.7 99.5-9 132.1-9s102.7-2.6 132.1 9c19.6 7.8 34.7 22.9 42.6 42.6 11.7 29.5 9 99.5 9 132.1s2.7 102.7-9 132.1z"],"x-twitter":["X","0 0 448 512","M357.2 48L427.8 48 273.6 224.2 455 464 313 464 201.7 318.6 74.5 464 3.8 464 168.7 275.5-5.2 48 140.4 48 240.9 180.9 357.2 48zM332.4 421.8l39.1 0-252.4-333.8-42 0 255.3 333.8z"],"youtube":["YouTube","0 0 576 512","M549.7 124.1C543.5 100.4 524.9 81.8 501.4 75.5 458.9 64 288.1 64 288.1 64S117.3 64 74.7 75.5C51.2 81.8 32.7 100.4 26.4 124.1 15 167 15 256.4 15 256.4s0 89.4 11.4 132.3c6.3 23.6 24.8 41.5 48.3 47.8 42.6 11.5 213.4 11.5 213.4 11.5s170.8 0 213.4-11.5c23.5-6.3 42-24.2 48.3-47.8 11.4-42.9 11.4-132.3 11.4-132.3s0-89.4-11.4-132.3zM232.2 337.6l0-162.4 142.7 81.2-142.7 81.2z"],"spotify":["Spotify","0 0 512 512","M256 8a248 248 0 1 0 0 496 248 248 0 1 0 0-496zM356.7 372.9c-4.2 0-6.8-1.3-10.7-3.6-62.4-37.6-135-39.2-206.7-24.5-3.9 1-9 2.6-11.9 2.6-9.7 0-15.8-7.7-15.8-15.8 0-10.3 6.1-15.2 13.6-16.8 81.9-18.1 165.6-16.5 237 26.2 6.1 3.9 9.7 7.4 9.7 16.5s-7.1 15.4-15.2 15.4zm26.9-65.6c-5.2 0-8.7-2.3-12.3-4.2-62.5-37-155.7-51.9-238.6-29.4-4.8 1.3-7.4 2.6-11.9 2.6-10.7 0-19.4-8.7-19.4-19.4s5.2-17.8 15.5-20.7c27.8-7.8 56.2-13.6 97.8-13.6 64.9 0 127.6 16.1 177 45.5 8.1 4.8 11.3 11 11.3 19.7-.1 10.8-8.5 19.5-19.4 19.5zm31-76.2c-5.2 0-8.4-1.3-12.9-3.9-71.2-42.5-198.5-52.7-280.9-29.7-3.6 1-8.1 2.6-12.9 2.6-13.2 0-23.3-10.3-23.3-23.6 0-13.6 8.4-21.3 17.4-23.9 35.2-10.3 74.6-15.2 117.5-15.2 73 0 149.5 15.2 205.4 47.8 7.8 4.5 12.9 10.7 12.9 22.6 0 13.6-11 23.3-23.2 23.3z"],"linkedin-in":["LinkedIn","0 0 448 512","M100.3 448l-92.9 0 0-299.1 92.9 0 0 299.1zM53.8 108.1C24.1 108.1 0 83.5 0 53.8 0 39.5 5.7 25.9 15.8 15.8s23.8-15.8 38-15.8 27.9 5.7 38 15.8 15.8 23.8 15.8 38c0 29.7-24.1 54.3-53.8 54.3zM447.9 448l-92.7 0 0-145.6c0-34.7-.7-79.2-48.3-79.2-48.3 0-55.7 37.7-55.7 76.7l0 148.1-92.8 0 0-299.1 89.1 0 0 40.8 1.3 0c12.4-23.5 42.7-48.3 87.9-48.3 94 0 111.3 61.9 111.3 142.3l0 164.3-.1 0z"],"facebook-f":["Facebook","0 0 320 512","M80 299.3l0 212.7 116 0 0-212.7 86.5 0 18-97.8-104.5 0 0-34.6c0-51.7 20.3-71.5 72.7-71.5 16.3 0 29.4 .4 37 1.2l0-88.7C291.4 4 256.4 0 236.2 0 129.3 0 80 50.5 80 159.4l0 42.1-66 0 0 97.8 66 0z"],"soundcloud":["SoundCloud","0 0 640 512","M640.2 298.6c-1.3 23.1-11.5 44.8-28.4 60.5s-39.2 24.4-62.3 24.1l-218 0c-4.8 0-9.4-2-12.8-5.4s-5.3-8-5.3-12.8l0-234.8c-.2-4 .9-8 3.1-11.4s5.3-6.1 9-7.7c0 0 20.1-13.9 62.3-13.9 25.8 0 51.1 6.9 73.3 20.1 17.3 10.2 32.3 23.8 44.1 40.1s20 34.8 24.2 54.4c7.5-2.1 15.3-3.2 23.1-3.2 11.7-.1 23.3 2.2 34.2 6.7s20.5 11.3 28.7 19.7 14.6 18.3 18.9 29.3 6.3 22.6 5.9 34.3zm-354-153.5c.1-1 0-2-.3-2.9s-.8-1.8-1.5-2.6-1.5-1.3-2.4-1.7c-1.8-.8-4-.8-5.8 0-.9 .4-1.7 1-2.4 1.7s-1.2 1.6-1.5 2.6-.4 1.9-.3 2.9c-6 78.9-10.6 152.9 0 231.6 .2 1.7 1 3.3 2.3 4.5 2.6 2.4 6.8 2.4 9.4 0 1.3-1.2 2.1-2.8 2.3-4.5 11.3-79.4 6.6-152 0-231.6l.2 0zm-44 27.3c-.2-1.8-1.1-3.5-2.4-4.7s-3.1-1.9-5-1.9-3.6 .7-5 1.9-2.2 2.9-2.4 4.7c-7.9 67.9-7.9 136.5 0 204.4 .3 1.8 1.2 3.4 2.5 4.5s3.1 1.8 4.8 1.8 3.5-.6 4.8-1.8 2.2-2.8 2.5-4.5c8.8-67.8 8.8-136.5 .1-204.4l.1 0zm-44.3-6.9c-.2-1.8-1-3.4-2.3-4.6s-3-1.8-4.8-1.8-3.5 .7-4.8 1.8-2.1 2.8-2.3 4.6c-6.7 72-10.2 139.3 0 211.1 0 1.9 .7 3.7 2.1 5s3.1 2.1 5 2.1 3.7-.7 5-2.1 2.1-3.1 2.1-5c10.5-72.8 7.3-138.2 .1-211.1l-.1 0zm-44 20.6c0-1.9-.8-3.8-2.1-5.2s-3.2-2.1-5.2-2.1-3.8 .8-5.2 2.1-2.1 3.2-2.1 5.2c-8.1 63.3-8.1 127.5 0 190.8 .2 1.8 1 3.4 2.4 4.6s3.1 1.9 4.8 1.9 3.5-.7 4.8-1.9 2.2-2.8 2.4-4.6c8.8-63.3 8.9-127.5 .3-190.8l-.1 0zm-44.5 47.6c0-1.9-.8-3.8-2.1-5.1s-3.2-2.1-5.1-2.1-3.8 .8-5.1 2.1-2.1 3.2-2.1 5.1c-10.5 49.2-5.5 93.9 .4 143.6 .3 1.6 1.1 3.1 2.3 4.2s2.8 1.7 4.5 1.7 3.2-.6 4.5-1.7 2.1-2.5 2.3-4.2c6.6-50.4 11.6-94.1 .4-143.6zm-44.1-7.5c-.2-1.8-1.1-3.5-2.4-4.8s-3.2-1.9-5-1.9-3.6 .7-5 1.9-2.2 2.9-2.4 4.8c-9.3 50.2-6.2 94.4 .3 144.5 .7 7.6 13.6 7.5 14.4 0 7.2-50.9 10.5-93.8 .3-144.5l-.2 0zM20.7 250.8c-.2-1.8-1.1-3.5-2.4-4.8s-3.2-1.9-5-1.9-3.6 .7-5 1.9-2.3 2.9-2.4 4.8c-8.5 33.7-5.9 61.6 .6 95.4 .2 1.7 1 3.3 2.3 4.4s2.9 1.8 4.7 1.8 3.4-.6 4.7-1.8 2.1-2.7 2.3-4.4c7.5-34.5 11.2-61.8 .4-95.4l-.2 0z"],"github":["GitHub","0 0 512 512","M216.5 362.5c-66-8-112.5-55.5-112.5-117 0-25 9-52 24-70-6.5-16.5-5.5-51.5 2-66 20-2.5 47 8 63 22.5 19-6 39-9 63.5-9s44.5 3 62.5 8.5c15.5-14 43-24.5 63-22 7 13.5 8 48.5 1.5 65.5 16 19 24.5 44.5 24.5 70.5 0 61.5-46.5 108-113.5 116.5 17 11 28.5 35 28.5 62.5l0 52C323 491.5 335.5 500 350.5 494 441 459.5 512 369 512 257 512 115.5 397 0 255.5 0S0 115.5 0 257c0 111 70.5 203 165.5 237.5 13.5 5 26.5-4 26.5-17.5l0-40c-7 3-16 5-24 5-33 0-52.5-18-66.5-51.5-5.5-13.5-11.5-21.5-23-23-6-.5-8-3-8-6 0-6 10-10.5 20-10.5 14.5 0 27 9 40 27.5 10 14.5 20.5 21 33 21s20.5-4.5 32-16c8.5-8.5 15-16 21-21z"],"tiktok":["TikTok","0 0 448 512","M448.5 209.9c-44 .1-87-13.6-122.8-39.2l0 178.7c0 33.1-10.1 65.4-29 92.6s-45.6 48-76.6 59.6-64.8 13.5-96.9 5.3-60.9-25.9-82.7-50.8-35.3-56-39-88.9 2.9-66.1 18.6-95.2 40-52.7 69.6-67.7 62.9-20.5 95.7-16l0 89.9c-15-4.7-31.1-4.6-46 .4s-27.9 14.6-37 27.3-14 28.1-13.9 43.9 5.2 31 14.5 43.7 22.4 22.1 37.4 26.9 31.1 4.8 46-.1 28-14.4 37.2-27.1 14.2-28.1 14.2-43.8l0-349.4 88 0c-.1 7.4 .6 14.9 1.9 22.2 3.1 16.3 9.4 31.9 18.7 45.7s21.3 25.6 35.2 34.6c19.9 13.1 43.2 20.1 67 20.1l0 87.4z"]};
data.social = (data.social || [])
  .map((s) => (s.icon === 'twitter' ? { ...s, icon: 'x-twitter' } : s))
  .filter((s) => s.url && ICONS[s.icon])
  .map((s) => {
    const [name, box, d] = ICONS[s.icon];
    return { ...s, name, svg: `<svg viewBox="${box}" aria-hidden="true" focusable="false"><path fill="currentColor" d="${d}"/></svg>` };
  });
// Social sharing needs full web addresses. GitHub Pages also serves story.html at /story.
const siteUrl = String(data.siteUrl || '').replace(/\/+$/, '');
data.shareImageUrl = /^https?:/.test(data.shareImage || '') ? data.shareImage : `${siteUrl}/${encodeURI(clean(data.shareImage).replace(/^\//, ''))}`;
data.pageUrl = `${siteUrl}/`;

// Blog posts: one text file each in content/blog.
const yaml = require('./scripts/vendor/js-yaml.min.js');
const { marked } = require('./scripts/vendor/marked.min.js');
const posts = (fs.existsSync('content/blog') ? fs.readdirSync('content/blog') : [])
  .filter((f) => f.endsWith('.md'))
  .map((f) => {
    const [, front, body] = fs.readFileSync(`content/blog/${f}`, 'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/) || [null, '', ''];
    const meta = yaml.load(front) || {};
    const date = meta.date instanceof Date ? meta.date.toISOString().slice(0, 10) : String(meta.date || '').slice(0, 10);
    return { ...meta, date, body, slug: f.replace(/\.md$/, '') };
  })
  .filter((p) => p.title)
  .sort((a, b) => b.date.localeCompare(a.date));
if (posts.length && !(data.menu || []).some((l) => l.url === 'blog.html')) data.menu = [...(data.menu || []), { label: 'Blog', url: 'blog.html' }];

// Search engines: each page gets its own description and main heading.
const SEO = {
  'story.html': ['Alexander Adhami, Creative Director', 'The story of Alexander Adhami, creative director of iFixYourMix: music, live entertainment and collaborations including Cirque du Soleil.'],
  'music-player.html': ['Music by Alexander Adhami', 'Listen to music by Alexander Adhami: Spotify releases and production music libraries from Universal and Warner Chappell.'],
  'cinematic-video-carousel.html': ['Films from iFixYourMix', 'Watch selected films and video work from iFixYourMix.'],
  'harmonic-proportion-engine.html': ['Harmonic Proportion Engine', 'A browser instrument where tuning, rhythm and geometry are one system, turning pitch ratios into sound and light.'],
  'MixEye.html': ['MixEye AI mixing assistant', 'Ask MixEye about mixing, EQ, compression and levels. A free AI mixing assistant from iFixYourMix, in English and Japanese.'],
  'AudioLab.html': ['AudioLAB online audio tools', 'Free online audio tools from iFixYourMix: mastering studio, mix analysis, stem splitter, MP3 compressor, theater tools and an EQ plug-in.'],
  'iFixYourMix_MIXER_DAW.html': ['iFixYourMix online mixer', 'A four channel mixer in your browser. Load drums, bass, guitar and vocals, then shape EQ and levels.'],
  'ifix-man.html': ['iFix-Man audio game', 'Play iFix-Man, a free maze game from iFixYourMix. Eat every dot and dodge the noise.'],
};
data.metaDescription = data.shareDescription;
// Tells search engines who the business is and which social accounts belong to it.
data.jsonLd = JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: data.shareTitle,
  alternateName: data.logoBold,
  url: data.pageUrl,
  logo: `${siteUrl}/static/favicon.png`,
  image: data.shareImageUrl,
  email: data.email,
  description: data.shareDescription,
  founder: { '@type': 'Person', name: 'Alexander Adhami', jobTitle: 'Creative Director' },
  knowsAbout: ['Music production', 'Branding', 'Live entertainment', 'Content strategy', 'Creativity workshops'],
  sameAs: (data.social || []).map((s) => s.url),
}).replace(/</g, '\\u003c');
// The header logo is the same bouncing light meter that closes the infographic (taken from Infographic.html).
const withMeter = (tpl) => {
  const found = fs.existsSync('Infographic.html') && fs.readFileSync('Infographic.html', 'utf8').match(/<svg class="li"[\s\S]*?<\/svg>/);
  if (!found) return tpl;
  const svg = found[0].replace(/^<svg class="li" role="img" aria-label="I"/, '<svg class="logo-icon" aria-hidden="true" focusable="false"');
  const css = '<style>#header .logo-icon,header .logo-icon{display:block;overflow:visible;filter:drop-shadow(0 0 1px #fff) drop-shadow(0 0 1px #fff) drop-shadow(0 0 6px rgba(255,200,87,.7))}.logo-icon rect{transition:opacity .12s}</style>\n';
  const script = `<script>
(function () {
  var bars = document.querySelectorAll('.logo-icon rect'), level = 4;
  if (!bars.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  setInterval(function () {
    level = Math.random() < .15 ? 6 + Math.floor(Math.random() * 4) : Math.max(1, Math.min(9, level + Math.floor(Math.random() * 5) - 2));
    bars.forEach(function (r, i) { r.style.opacity = (8 - i) < level ? 0 : .8; });
  }, 140);
})();
</script>
`;
  return tpl
    .replace(/\{\{\?logoIcon\}\}<img class="logo-icon"[^>]*>\{\{\/\?logoIcon\}\}/, () => svg)
    .replace('</head>', () => `${css}</head>`)
    .replace('</body>', () => `${script}</body>`);
};
fs.writeFileSync('_site/index.html', fill(withMeter(fs.readFileSync('src/template.html', 'utf8')), data));

// Give every tool page the site menu. Your file is copied to name-app.html untouched,
// and name.html becomes a menu bar with that copy filling the rest of the screen.
const links = [...(data.menu || []), ...(data.menuButtons || [])];
const home = (url) => (String(url).startsWith('#') ? `index.html${url}` : url);
const tools = new Set([...links, ...(data.tiles || [])].map((l) => String(l.url)));
const pages = [data.pageUrl];
// Copies shown inside a frame count as part of the framing page, not as separate search results.
const embedded = (path) => {
  const html = fs.readFileSync(path, 'utf8');
  const tag = '<meta name="robots" content="noindex,indexifembedded">';
  fs.writeFileSync(path, /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => `${m}\n${tag}`) : html.replace(/^(\s*<!doctype[^>]*>)?/i, (m) => `${m}\n${tag}`));
};
for (const p of data.panels) if (p.page) embedded(`_site/${p.page.split('?')[0]}`);
if (data.homeEmbed) embedded(`_site/${data.homeEmbed}`);
const shell = withMeter(fs.readFileSync('src/tool.html', 'utf8'));
for (const file of tools) {
  if (!/^[\w .-]+\.html$/i.test(file) || file === 'index.html' || !fs.existsSync(file)) continue;
  const app = file.replace(/\.html$/i, '-app.html');
  fs.copyFileSync(file, `_site/${app}`);
  embedded(`_site/${app}`);
  const label = links.find((l) => l.url === file) || (data.tiles || []).find((l) => l.url === file) || {};
  const [heading, description] = SEO[file] || [label.label || label.title || file, data.shareDescription];
  pages.push(`${siteUrl}/${encodeURI(file.replace(/\.html$/i, ''))}`);
  fs.writeFileSync(`_site/${file}`, fill(shell, {
    ...data,
    heading,
    metaDescription: description,
    toolName: label.label || label.title || file,
    pageUrl: `${siteUrl}/${encodeURI(file.replace(/\.html$/i, ''))}`,
    app,
    links: links.map((l) => ({ label: l.label, href: home(l.url), current: l.url === file ? 'page' : 'false' })),
  }));
}

if (posts.length) {
  // Blog pages use the same header and menu as the tool pages, with the text directly on the page.
  const css = `<style>
html,body{height:auto;overflow:auto}body{display:block;min-height:100vh}header{position:sticky;top:0;z-index:5}
main{max-width:46rem;margin:0 auto;padding:2rem 1.25rem 4rem;font-family:system-ui,-apple-system,"Segoe UI",Roboto,"Hiragino Sans",sans-serif;font-size:1.05rem;line-height:1.7;overflow-wrap:break-word}
main h1{font-size:1.9rem;line-height:1.2;margin:0 0 .5rem}main h2,main h3{line-height:1.3;margin:2em 0 .5em}
main a{color:#9bf1ff;text-decoration:underline}main img{display:block;max-width:100%;height:auto;margin:1.25rem auto;border-radius:8px}
main iframe{display:block;flex:none;width:100%;aspect-ratio:16/9;height:auto;margin:1.25rem 0}main table{display:block;overflow:auto}main pre{overflow:auto}
main blockquote{margin:1.5em 0;padding-left:1em;border-left:3px solid #ff3d9a}
.date{color:#a9b0d6;font-size:.85rem;margin:0 0 1.5rem}
.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(17rem,1fr));gap:1.25rem;list-style:none;padding:0}
.cards a{display:block;height:100%;text-decoration:none;color:#fff;background:#2e3450;border-radius:10px;overflow:hidden}
.cards img{width:100%;aspect-ratio:16/10;object-fit:cover;margin:0;border-radius:0}
.cards div{padding:.9rem 1rem 1.1rem}.cards h2{font-size:1.05rem;margin:0 0 .4rem;line-height:1.35}.cards .date{margin:0}
main.wide{max-width:70rem}
</style>
</head>`;
  const layout = shell
    .replace('</head>', () => css)
    .replace(/<h1 class="sr-only">[\s\S]*?<\/iframe>/, '<main class="{{mainClass}}">{{&content}}</main>')
    .replace(/  app\.addEventListener\('load'[^\n]*\n  app\.src[^\n]*\n/, '')
    .replace("var app = document.getElementById('app'), menu", 'var menu');
  const nav = (data.menu || []).concat(data.menuButtons || []).map((l) => ({ label: l.label, href: home(l.url), current: l.url === 'blog.html' ? 'page' : 'false' }));
  const day = (d) => (d ? new Date(`${d}T00:00:00Z`).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }) : '');
  const local = (v) => String(v || '').replace(/^\/images\//, 'images/');
  const render = (md) => marked
    .parse(md.replace(/^[ \t]*<?(https?:\/\/(?:youtu\.be\/|(?:www\.)?youtube\.com\/watch\?v=)[^\s>]+)>?[ \t]*$/gm, (line, url) => (youtube(url) ? `<iframe src="${youtube(url)}" title="Video" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen loading="lazy"></iframe>` : line)))
    .replace(/(src|href)="\/(?!\/)/g, '$1="');
  const write = (file, path, fields, image) => {
    const pageUrl = `${siteUrl}/${path}`;
    pages.push(pageUrl);
    let page = layout;
    if (image) page = page.replace(/\{\{shareImageUrl\}\}/g, () => esc(`${siteUrl}/${encodeURI(image)}`));
    if (fields.social_title) page = page.replace(/\{\{shareTitle\}\}(?=">\n<meta (property="og:desc|name="twitter:desc))/g, () => esc(fields.social_title));
    page = page.replace(/\{\{shareDescription\}\}/g, '{{metaDescription}}');
    let out = fill(page, { ...data, ...fields, pageUrl, links: nav });
    // Pages inside blog/ find the pictures and menu links one folder up.
    if (file.includes('/')) out = out.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<base href="../">');
    fs.writeFileSync(`_site/${file}`, out);
  };
  fs.mkdirSync('_site/blog');
  write('blog.html', 'blog', {
    toolName: 'Blog',
    metaDescription: 'Articles from iFixYourMix on music, AI mixing, live sound, creativity and entertainment.',
    mainClass: 'wide',
    content: `<h1>Blog</h1><ul class="cards">${posts.map((p) => `<li><a href="blog/${p.slug}.html">${p.cover ? `<img src="${esc(local(p.cover))}" alt="" loading="lazy">` : ''}<div><h2>${esc(p.title)}</h2><p class="date">${day(p.date)}</p></div></a></li>`).join('\n')}</ul>`,
  });
  for (const p of posts) {
    write(`blog/${p.slug}.html`, `blog/${p.slug}`, {
      toolName: p.title,
      social_title: p.title,
      metaDescription: p.description || data.shareDescription,
      mainClass: 'post',
      content: `<article><h1>${esc(p.title)}</h1><p class="date">${day(p.date)}</p>${render(p.body)}</article><p><a href="blog.html">← All posts</a></p>`,
    }, p.cover ? local(p.cover) : '');
  }
}

fs.writeFileSync('_site/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((u) => `  <url><loc>${esc(u)}</loc></url>`).join('\n')}\n</urlset>\n`);
fs.writeFileSync('_site/robots.txt', `User-agent: *\nDisallow: /admin/\n\nSitemap: ${siteUrl}/sitemap.xml\n`);
// Old Wix addresses forward to the new pages (read by Cloudflare).
fs.writeFileSync('_site/_redirects', [
  '/about /story 301',
  '/music /music-player 301',
  '/film /cinematic-video-carousel 301',
  '/mixeye /MixEye 301',
  '/audiolab /AudioLab 301',
  '/genscape /harmonic-proportion-engine 301',
  // Old Wix post addresses lead to the same post here.
  ...(posts.length
    ? [...posts.filter((p) => p.wixSlug && p.wixSlug !== p.slug).map((p) => `/post/${encodeURIComponent(p.wixSlug)} /blog/${p.slug} 301`), '/post/:slug /blog/:slug 301']
    : ['/blog / 302']),
].join('\n') + '\n');

// On GitHub, point the editor at this repository automatically.
const repo = process.env.GITHUB_REPOSITORY;
if (repo) {
  const path = '_site/admin/config.yml';
  fs.writeFileSync(path, fs.readFileSync(path, 'utf8').replace('OWNER/REPO', repo));
}
console.log('Built _site/');
