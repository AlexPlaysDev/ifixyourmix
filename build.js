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
    .replace(/\{\{nl:(\w+)\}\}/g, (_, key) => esc(obj[key]).replace(/\n/g, '<br />\n'))
    .replace(/\{\{(\w+)\}\}/g, (_, key) => esc(clean(obj[key])));

fs.rmSync('_site', { recursive: true, force: true });
fs.mkdirSync('_site');
for (const dir of ['assets', 'images', 'admin', 'audio']) {
  if (fs.existsSync(dir)) fs.cpSync(dir, `_site/${dir}`, { recursive: true });
}
for (const file of fs.readdirSync('.')) {
  if (file !== 'build.js' && /\.(html|js|css|png|jpe?g|svg|mp3|wav|m4a|mp4)$/i.test(file)) fs.copyFileSync(file, `_site/${file}`);
}
// Show the embedded page only once its file has been uploaded.
if (data.homeEmbed && !fs.existsSync(data.homeEmbed)) data.homeEmbed = '';
fs.writeFileSync('_site/index.html', fill(fs.readFileSync('src/template.html', 'utf8'), data));

// On GitHub, point the editor at this repository automatically.
const repo = process.env.GITHUB_REPOSITORY;
if (repo) {
  const path = '_site/admin/config.yml';
  fs.writeFileSync(path, fs.readFileSync(path, 'utf8').replace('OWNER/REPO', repo));
}
console.log('Built _site/');
