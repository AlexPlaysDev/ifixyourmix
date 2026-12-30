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
    .replace(/\{\{nl:(\w+)\}\}/g, (_, key) => esc(obj[key]).replace(/\n/g, '<br />\n'))
    .replace(/\{\{(\w+)\}\}/g, (_, key) => esc(clean(obj[key])));

fs.rmSync('_site', { recursive: true, force: true });
fs.mkdirSync('_site');
for (const dir of ['assets', 'images', 'admin', 'audio', 'video', 'static']) {
  if (fs.existsSync(dir)) fs.cpSync(dir, `_site/${dir}`, { recursive: true });
}
for (const file of fs.readdirSync('.')) {
  if (file !== 'build.js' && /\.(html|js|css|png|jpe?g|svg|mp3|wav|m4a|mp4)$/i.test(file)) fs.copyFileSync(file, `_site/${file}`);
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
// A picture chosen for the light part of the header logo shows as a small icon.
if (/\.(png|jpe?g|svg|webp)$/i.test(data.logoLight || '')) {
  data.logoIcon = data.logoLight;
  data.logoLight = '';
}
fs.writeFileSync('_site/index.html', fill(fs.readFileSync('src/template.html', 'utf8'), data));

// Give every tool page the site menu. Your file is copied to name-app.html untouched,
// and name.html becomes a menu bar with that copy filling the rest of the screen.
const links = [...(data.menu || []), ...(data.menuButtons || [])];
const home = (url) => (String(url).startsWith('#') ? `index.html${url}` : url);
const tools = new Set([...links, ...(data.tiles || [])].map((l) => String(l.url)));
const shell = fs.readFileSync('src/tool.html', 'utf8');
for (const file of tools) {
  if (!/^[\w .-]+\.html$/i.test(file) || file === 'index.html' || !fs.existsSync(file)) continue;
  const app = file.replace(/\.html$/i, '-app.html');
  fs.copyFileSync(file, `_site/${app}`);
  const label = links.find((l) => l.url === file) || (data.tiles || []).find((l) => l.url === file) || {};
  fs.writeFileSync(`_site/${file}`, fill(shell, {
    ...data,
    toolName: label.label || label.title || file,
    app,
    links: links.map((l) => ({ label: l.label, href: home(l.url), current: l.url === file ? 'page' : 'false' })),
  }));
}

// On GitHub, point the editor at this repository automatically.
const repo = process.env.GITHUB_REPOSITORY;
if (repo) {
  const path = '_site/admin/config.yml';
  fs.writeFileSync(path, fs.readFileSync(path, 'utf8').replace('OWNER/REPO', repo));
}
console.log('Built _site/');
