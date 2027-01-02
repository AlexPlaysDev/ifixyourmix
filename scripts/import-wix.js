// Copies posts from the old Wix blog into content/blog (text) and images/blog (pictures).
// Posts that are already on the new site are left exactly as they are.
// Run it from GitHub: Actions > Import blog from Wix > Run workflow.
const fs = require('fs');
const cheerio = require('cheerio');
const Turndown = require('turndown');

const SITE = (process.env.WIX_SITE || 'https://mail95360.wixsite.com/ifixyourmix').replace(/\/$/, '');
const HEADERS = { 'user-agent': 'Mozilla/5.0 (compatible; iFixYourMix-blog-import)' };
const warnings = [];
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

async function get(url, binary) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers: HEADERS });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return binary ? { type: res.headers.get('content-type') || '', data: Buffer.from(await res.arrayBuffer()) } : await res.text();
    } catch (error) {
      if (attempt === 5 || /HTTP 404/.test(error.message)) throw new Error(`${url}: ${error.message}`);
      await pause(5000 * attempt); // Wix slows down fast visitors
    }
  }
}

// Only links that belong to this blog (not /post/ links to other websites).
const ours = (link) => /^\/(?!\/)/.test(link) || link.startsWith(SITE) || /^https?:\/\/(www\.)?ifixyourmix\.com\//.test(link);
const found = new Map();
function add(link) {
  const match = ours(String(link)) && String(link).match(/\/post\/([^/?#"<\s]+)/);
  if (match && !found.has(decodeURIComponent(match[1]))) found.set(decodeURIComponent(match[1]), `${SITE}/post/${match[1]}`);
}

// Every post address: the sitemaps, the feed, every page of the blog and of each category.
async function findPosts() {
  const seen = new Set();
  async function sitemap(url) {
    if (seen.has(url)) return;
    seen.add(url);
    let xml;
    try { xml = await get(url); } catch { return; }
    for (const [, loc] of xml.matchAll(/<(?:loc|link)>\s*(?:<!\[CDATA\[)?\s*([^<\]]+?)\s*(?:\]\]>)?\s*<\/(?:loc|link)>/g)) {
      const link = loc.replace(/&amp;/g, '&');
      if (/sitemap[^/]*\.xml/.test(link)) await sitemap(link.replace(/^https?:\/\/(www\.)?ifixyourmix\.com/, SITE));
      else add(link);
    }
  }
  await sitemap(`${SITE}/sitemap.xml`);
  await sitemap(`${SITE}/blog-posts-sitemap.xml`);
  await sitemap(`${SITE}/blog-feed.xml`);

  const lists = [`${SITE}/blog`];
  for (let i = 0; i < lists.length; i++) {
    for (let page = 1; page <= 50; page++) {
      const before = found.size;
      let $;
      try { $ = cheerio.load(await get(page === 1 ? lists[i] : `${lists[i]}/page/${page}`)); } catch (error) {
        if (page === 1) warnings.push(error.message);
        break;
      }
      const here = $('a[href*="/post/"]').map((_, a) => $(a).attr('href')).get();
      here.forEach(add);
      $('a[href*="/blog/categories/"]').each((_, a) => {
        const link = $(a).attr('href').split(/[?#]/)[0].replace(/\/page\/\d+$/, '').replace(/\/$/, '');
        if (link.startsWith(SITE) && !lists.includes(link)) lists.push(link);
      });
      // Page 2 of a category can repeat known posts, so stop only when a later page brings nothing new.
      if (!here.length || (page > 2 && found.size === before)) break;
      await pause(500);
    }
  }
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
  $('a[href*="/post/"]').each((_, a) => add($(a).attr('href'))); // older posts are often linked from newer ones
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
    const own = ours(href) && href.match(/\/post\/([^?#]+)/);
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
  console.log(`found ${posts.size} posts so far`);
  const added = [], failed = [];
  let kept = 0;
  // The list can grow while it is being read, as posts link to other posts.
  for (const [slug, url] of posts) {
    if (fs.existsSync(`content/blog/${plain(slug)}.md`)) {
      kept++;
      try { cheerio.load(await get(url))('a[href*="/post/"]').map((_, a) => a.attribs.href).get().forEach(add); } catch {}
    } else {
      try { await importPost(slug, url); added.push(slug); } catch (error) { failed.push(error.message); }
    }
    await pause(1500);
  }
  const report = [`Found ${posts.size} posts. Added ${added.length}, already here ${kept}, failed ${failed.length}.`,
    ...added.map((s) => `added: ${s}`), ...failed.map((s) => `FAILED: ${s}`), ...warnings].join('\n');
  console.log(report);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, report.replace(/\n/g, '\n\n'));
  if (!posts.size) { console.error('No posts were found.'); process.exit(1); }
})();
