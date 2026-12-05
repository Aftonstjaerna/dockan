// testar nyhetstolkning och konfigurationens städning direkt ur main.js
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/../src/main.js', 'utf8');
const pick = (a, b) => src.slice(src.indexOf(a), src.indexOf(b, src.indexOf(a)));
const run = new Function('fetch', 'config', pick('const cached = new Map();', 'const rates = ') + 'return news();');
const rss = `<rss><channel><title>X</title><item><title><![CDATA[Snö & is]]></title><link>https://a.se/1</link></item><item><title>R&#228;ven &amp; b&#xE4;ret</title><link>https://a.se/2</link></item></channel></rss>`;
const atom = `<feed><entry><title type="html">Hej</title><link rel="alternate" href="https://b.se/x"/></entry></feed>`;
(async () => {
  for (const [name, xml] of [['rss', rss], ['atom', atom]]) {
    const r = await run(async () => ({ ok: true, text: async () => xml }), { newsUrl: 'https://' + name });
    console.log(name, JSON.stringify(r));
  }
})();
