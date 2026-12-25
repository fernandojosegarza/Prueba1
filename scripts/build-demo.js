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
const js = ['const M = {};', wrap(catalog, 'catalog'), wrap(planner, 'planner'), wrap(api, 'api'), wrap(icons, 'icons'), wrap(seed, 'seed'), wrap(app, 'app'), 'M.seed.startDemo();'].join('\n').replace(/<\/script/gi, '<\\/script');
await mkdir(path.join(root, 'dist'), { recursive: true });
const page = `<title>Casa en orden</title>
<meta name="claude:search" content="Demo de una aplicación para organizar las actividades del hogar. Un administrador contesta un cuestionario, recibe un plan recomendado y ve reportes; cada empleada ve su calendario diario, marca lo terminado y explica lo que no se pudo. Azul cobalto con mosaicos de colores por área. También: planeador de limpieza, agenda doméstica, chore tracker.">
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Rubik:wght@400;500;600;700&display=swap">
<style>${css}
.demo{background:var(--sun);color:#131a35;padding:calc(env(safe-area-inset-top,0px) + 8px) var(--gr) 8px var(--gl);margin-top:calc(-1*env(safe-area-inset-top,0px));font-size:14px}.demo>div{max-width:1080px;margin:auto;display:flex;flex-wrap:wrap;gap:6px;align-items:center}.demo b{flex:1 0 100%}.demo button{min-height:44px;padding:4px 9px;border-radius:10px;font-weight:600;background:#ffffff80;color:#131a35}.demo [aria-pressed=true]{background:#131a35;color:#fff}.top{margin-top:0;padding-top:14px}
</style>
<div class="demo"><div><b>Demo con datos de ejemplo. Ver como:</b><button data-r="admin">Administrador</button><button data-r="lupita">Lupita</button><button data-r="rosa">Rosa</button><button data-r="new">Cuestionario</button></div></div>
<div id="app"></div><div id="sheet" hidden></div><div id="toast" role="status" aria-live="polite"></div>
<script>{
${js}
}</script>
`;
await writeFile(path.join(root, 'dist/demo.html'), page);
await mkdir(path.join(root, 'docs'), { recursive: true });
await writeFile(path.join(root, 'docs/index.html'), `<!doctype html>
<html lang="es">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
${page}</html>
`);
console.log('docs/index.html y dist/demo.html listos');
