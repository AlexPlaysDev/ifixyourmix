// Copies every post from the Wix blog into content/blog (text) and images/blog (pictures).
// Run it from GitHub: Actions > Import blog from Wix > Run workflow.
const fs = require('fs');
const cheerio = require('cheerio');
const Turndown = require('turndown');

const SITE = (process.env.WIX_SITE || 'https://www.ifixyourmix.com').replace(/\/$/, '');
const HEADERS = { 'user-agent': 'Mozilla/5.0 (compatible; iFixYourMix-blog-import)' };
const warnings = [];

async function get(url, binary) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers: HEADERS });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return binary ? { type: res.headers.get('content-type') || '', data: Buffer.from(await res.arrayBuffer()) } : await res.text();
    } catch (error) {
      if (attempt === 3) throw new Error(`${url}: ${error.message}`);
      await new Promise((done) => setTimeout(done, 2000 * attempt));
    }
  }
}

// Every post address, from the sitemaps and the blog page.
async function findPosts() {
  const found = new Map();
  const add = (link) => {
    const match = String(link).match(/\/post\/([^/?#"<\s]+)/);
    if (match) found.set(decodeURIComponent(match[1]), `${SITE}/post/${match[1]}`);
  };
  const seen = new Set();
  async function sitemap(url) {
    if (seen.has(url)) return;
    seen.add(url);
    let xml;
    try { xml = await get(url); } catch { return; }
    for (const [, loc] of xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)) {
      const link = loc.replace(/&amp;/g, '&');
      if (/sitemap[^/]*\.xml/.test(link)) await sitemap(link.replace(/^https?:\/\/(www\.)?ifixyourmix\.com/, SITE));
      else add(link);
    }
  }
  await sitemap(`${SITE}/sitemap.xml`);
  await sitemap(`${SITE}/blog-posts-sitemap.xml`);
  try {
    const $ = cheerio.load(await get(`${SITE}/blog`));
    $('a[href*="/post/"]').each((_, a) => add($(a).attr('href')));
  } catch (error) { warnings.push(error.message); }
  return found;
}

const plain = (slug) => slug.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 90);

// Wix shows small blurred copies first; this gives the address of the original picture.
const original = (src) => String(src || '').replace(/^(https?:\/\/static\.wixstatic\.com\/media\/[^/?]+)\/v1\/.*$/, '$1');

async function savePicture(src, slug, name) {
  const { type, data } = await get(src, true);
  const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp', 'image/avif': 'avif' }[type.split(';')[0]] || 'jpg';
  fs.mkdirSync(`images/blog/${slug}`, { recursive: true });
  fs.writeFileSync(`images/blog/${slug}/${name}.${ext}`, data);
  return `/images/blog/${slug}/${name}.${ext}`;
}

const youtubeId = (value) => (String(value).match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?v=|embed\/|shorts\/)|i\.ytimg\.com\/vi(?:_webp)?\/)([\w-]{11})/) || [])[1];

async function importPost(sourceSlug, url) {
  const $ = cheerio.load(await get(url));
  const meta = (name) => $(`meta[property="${name}"], meta[name="${name}"]`).attr('content') || '';
  const slug = plain(sourceSlug);
  let ld = {};
  $('script[type="application/ld+json"]').each((_, s) => {
    try { const j = JSON.parse($(s).text()); if (/Posting|Article/.test(j['@type'])) ld = j; } catch {}
  });
  const title = (ld.headline || meta('og:title') || $('h1').first().text()).split(' | ')[0].trim();
  const date = (ld.datePublished || meta('article:published_time') || '').slice(0, 10);
  if (!date) warnings.push(`${slug}: no date found`);

  const body = ['[data-hook="post-description"]', '[data-id="rich-content-viewer"]', '[data-hook="post"] article', 'article']
    .map((selector) => $(selector).first()).find((el) => el.length && (el.text().trim().length > 80 || el.find('img').length));
  if (!body) throw new Error(`${slug}: could not find the text of this post`);

  // Videos become a plain YouTube link on its own line; the site turns that into a player.
  const videos = body.find('iframe, [data-hook*="video" i], [data-hook*="Video"]');
  videos.each((_, el) => {
    const element = $(el);
    if (!element.closest(body).length) return;
    const id = youtubeId($.html(element));
    if (id) element.replaceWith(`<p>https://youtu.be/${id}</p>`);
    else if (el.tagName === 'iframe' && /spotify|soundcloud|vimeo/.test(element.attr('src') || '')) element.replaceWith(`<p><a href="${element.attr('src')}">${element.attr('src')}</a></p>`);
    else warnings.push(`${slug}: a video or embed could not be copied`);
  });
  body.find('script, style, noscript, button, svg, nav, footer, form, [data-hook*="share"]').remove();

  let count = 0;
  for (const el of body.find('wow-image, img').toArray()) {
    const element = $(el);
    if (!element.closest(body).length) continue;
    const img = el.tagName === 'img' ? element : element.find('img').first();
    let src = '';
    if (el.tagName !== 'img') {
      try { const uri = JSON.parse(element.attr('data-image-info')).imageData.uri; if (uri) src = `https://static.wixstatic.com/media/${uri}`; } catch {}
    }
    src = original(src || img.attr('data-pin-media') || img.attr('src') || img.attr('data-src'));
    if (!/^https?:/.test(src)) { element.remove(); continue; }
    const alt = (img.attr('alt') || '').replace(/["<>]/g, '').replace(/\.(jpe?g|png|webp|gif)$/i, '');
    try {
      const saved = await savePicture(src, slug, ++count);
      element.replaceWith(`<img src="${saved}" alt="${alt}">`);
    } catch (error) { warnings.push(`${slug}: picture not copied (${error.message})`); element.remove(); }
  }

  body.find('a[href]').each((_, a) => {
    const href = $(a).attr('href');
    const own = href.match(/^https?:\/\/(?:www\.)?ifixyourmix\.com\/post\/([^?#]+)/);
    if (own) $(a).attr('href', `/blog/${plain(decodeURIComponent(own[1]))}`);
  });

  const turndown = new Turndown({ headingStyle: 'atx', bulletListMarker: '-', codeBlockStyle: 'fenced' });
  turndown.keep(['table']);
  turndown.addRule('video-link', { filter: (node) => node.nodeName === 'P' && /^https:\/\/youtu\.be\/[\w-]{11}$/.test(node.textContent.trim()), replacement: (text, node) => `\n\n${node.textContent.trim()}\n\n` });
  const markdown = turndown.turndown(body.html()).replace(/\u200b/g, '').replace(/\n{3,}/g, '\n\n').trim();

  let cover = '';
  const coverSrc = original(meta('og:image'));
  if (coverSrc) {
    try { cover = await savePicture(coverSrc, slug, 'cover'); } catch (error) { warnings.push(`${slug}: cover not copied (${error.message})`); }
  }
  const front = { title, date, description: (meta('og:description') || ld.description || '').trim(), cover, wixSlug: sourceSlug };
  fs.mkdirSync('content/blog', { recursive: true });
  fs.writeFileSync(`content/blog/${slug}.md`, `---\n${Object.entries(front).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join('\n')}\n---\n\n${markdown}\n`);
  console.log(`saved ${slug} (${count} pictures)`);
}

(async () => {
  const posts = await findPosts();
  console.log(`found ${posts.size} posts`);
  let saved = 0;
  for (const [slug, url] of posts) {
    try { await importPost(slug, url); saved++; } catch (error) { warnings.push(error.message); }
  }
  const report = [`Found ${posts.size} posts, saved ${saved}.`, ...warnings].join('\n');
  console.log(report);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, report.replace(/\n/g, '\n\n'));
  if (!saved) { console.error('No posts were saved.'); process.exit(1); }
})();
