// Genera docs/index.html (GitHub Pages) y dist/demo.html: la misma aplicación en un solo archivo, con datos de ejemplo guardados en el navegador.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
const root = path.join(import.meta.dirname, '..'), read = f => readFile(path.join(root, f), 'utf8');
const wrap = (src, name) => {
  const out = [];
  src = src.replace(/^import \{([^}]+)\} from '.*\/(\w+)\.js';$/gm, (_, n, m) => `const {${n}} = M.${m};`)
    .replace(/^export (const|function|class) (\w+)/gm, (_, k, n) => { out.push(n); return `${k} ${n}`; });
  return `M.${name} = (() => {\n${src}\nreturn {${out.join(',')}};\n})();`;
};
const [css, catalog, planner, api, icons, seed, app] = await Promise.all(['public/style.css', 'core/catalog.js', 'core/planner.js', 'core/api.js', 'public/icons.js', 'scripts/demo-seed.js', 'public/app.js'].map(read));
const { api: apiUrl } = JSON.parse(await read('config.json'));
const bundle = parts => ['const M = {};', ...parts].join('\n').replace(/<\/script/gi, '<\\/script');
const demoJs = bundle([wrap(catalog, 'catalog'), wrap(planner, 'planner'), wrap(api, 'api'), wrap(icons, 'icons'), wrap(seed, 'seed'), wrap(app, 'app'), 'M.seed.startDemo();']);
const appJs = bundle([`globalThis.API_URL = ${JSON.stringify(apiUrl)};`, wrap(catalog, 'catalog'), wrap(icons, 'icons'), wrap(app, 'app')]);
const font = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Rubik:wght@400;500;600;700&display=swap">';
const roots = '<div id="app"></div><div id="sheet" hidden></div><div id="toast" role="status" aria-live="polite"></div>';
await mkdir(path.join(root, 'dist'), { recursive: true });
const page = `<title>Casa en orden</title>
<meta name="claude:search" content="Demo de una aplicación para organizar las actividades del hogar. Un administrador contesta un cuestionario, recibe un plan recomendado y ve reportes; cada empleada ve su calendario diario, marca lo terminado y explica lo que no se pudo. Azul cobalto con mosaicos de colores por área. También: planeador de limpieza, agenda doméstica, chore tracker.">
<meta name="claude:viewport-fit-sides" content="cover">
${font}
<style>${css}
.demo{background:var(--sun);color:#131a35;padding:calc(env(safe-area-inset-top,0px) + 8px) var(--gr) 8px var(--gl);margin-top:calc(-1*env(safe-area-inset-top,0px));font-size:14px}.demo>div{max-width:1080px;margin:auto;display:flex;flex-wrap:wrap;gap:6px;align-items:center}.demo b{flex:1 0 100%}.demo button{min-height:44px;padding:4px 9px;border-radius:10px;font-weight:600;background:#ffffff80;color:#131a35}.demo [aria-pressed=true]{background:#131a35;color:#fff}.top{margin-top:0;padding-top:14px}
</style>
<div class="demo"><div><b>Demo con datos de ejemplo. Ver como:</b><button data-r="admin">Administrador</button><button data-r="lupita">Lupita</button><button data-r="rosa">Rosa</button><button data-r="new">Cuestionario</button></div></div>
${roots}
<script>{
${demoJs}
}</script>
`;
await writeFile(path.join(root, 'dist/demo.html'), page);
await mkdir(path.join(root, 'docs'), { recursive: true });
const doc = inner => `<!doctype html>\n<html lang="es">\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n<meta name="theme-color" content="#1f3c9e">\n<link rel="icon" href="icon.svg" type="image/svg+xml">\n<link rel="manifest" href="app.webmanifest">\n${inner}</html>\n`;
const put = (f, t) => writeFile(path.join(root, 'docs', f), t);
await put('demo.html', doc(page));
// Sin API configurada en config.json, la página principal es la demo.
await put('index.html', doc(apiUrl ? `<title>Casa en orden</title>\n${font}\n<style>${css}</style>\n${roots}\n<script>{\n${appJs}\n}</script>\n` : page));
await put('icon.svg', await read('public/icon.svg'));
await put('app.webmanifest', (await read('public/app.webmanifest')).replace('"start_url":"/"', '"start_url":"./"').replace('"/icon.svg"', '"icon.svg"'));
console.log(`docs/ listo (${apiUrl ? 'app con API' : 'solo demo'})`);
