// Live preview for the Home Page, styled with the site's own CSS.
(() => {
  const siteUrl = (path) => new URL('../' + String(path).replace(/^\//, ''), window.location.href).href;
  CMS.registerPreviewStyle(siteUrl('assets/css/main.css'));

  const lines = (text) =>
    String(text || '').split('\n').flatMap((line, i) => (i ? [h('br', { key: 'br' + i }), line] : [line]));

  const HomePreview = createClass({
    render: function () {
      const { entry, getAsset } = this.props;
      const data = entry.get('data').toJS();
      // New uploads get a temporary URL; existing images load from the site.
      const image = (path) => {
        if (!path) return '';
        const url = String((getAsset(path) || {}).url || '');
        return url.startsWith('blob:') ? url : siteUrl(path);
      };
      const title = (tag, text) => h('header', { className: 'major' }, h(tag, {}, text));

      return h('div', { id: 'wrapper' },
        h('section', { id: 'banner', className: 'major' },
          h('div', { className: 'inner' },
            title('h1', data.bannerHeading),
            h('div', { className: 'content' },
              h('p', {}, lines(data.bannerText)),
              h('ul', { className: 'actions' }, h('li', {}, h('a', { className: 'button next' }, data.bannerButton)))))),
        h('div', { id: 'main' },
          h('section', { id: 'one', className: 'tiles' },
            (data.tiles || []).map((tile, i) =>
              h('article', { key: i, style: { backgroundImage: `url("${image(tile.image)}")` } },
                h('header', { className: 'major' }, h('h3', {}, tile.title), h('p', {}, tile.text))))),
          h('section', { id: 'two' },
            h('div', { className: 'inner' },
              title('h2', data.aboutHeading),
              h('p', {}, lines(data.aboutText)),
              h('ul', { className: 'actions' }, h('li', {}, h('a', { className: 'button next' }, data.aboutButtonLabel)))))),
        h('section', { id: 'contact' },
          h('div', { className: 'inner' },
            h('section', {},
              h('h3', {}, 'Email'), h('p', {}, data.email),
              data.phone ? h('h3', {}, 'Phone') : null, data.phone ? h('p', {}, data.phone) : null,
              data.address ? h('h3', {}, 'Address') : null, data.address ? h('p', {}, lines(data.address)) : null))),
        h('footer', { id: 'footer' },
          h('div', { className: 'inner' }, h('ul', { className: 'copyright' }, h('li', {}, '© ' + (data.copyright || ''))))));
    },
  });

  CMS.registerPreviewTemplate('home', HomePreview);
})();
