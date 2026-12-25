// Bienvenida, conexión con GitHub, invitaciones y ajustes.
const LINK_REPO = 'https://github.com/new?name=casa-datos&visibility=private', LINK_CLAVE = 'https://github.com/settings/personal-access-tokens/new?name=Casa%20en%20orden&contents=write&expires_in=365';
function vistaInicio(err = '') {
  const areas = Object.keys(AREAS), wall = ACTIVITY_ICONS.slice(0, 23).concat('home').map((n, i) => `<div class="a-${areas[(i * 3) % 7]}">${icon(n)}</div>`).join('');
  paint(`<main class="auth"><div class="wall" aria-hidden="true">${wall}</div><form data-s="entrar"><h1>Casa en orden</h1><p class="dim">Organiza las tareas de tu casa y ve qué ya se terminó.</p>${err ? `<p class="err">${esc(err)}</p>` : ''}
    <button type="button" class="btn main full" data-a="empezar">Soy administrador: empezar</button><button type="button" class="btn full" data-a="ejemplo">Ver un ejemplo</button>
    <h2 style="margin-top:12px">¿Te mandaron una invitación?</h2><label class="f">Pega aquí el enlace completo<input id="inv" name="inv" autocomplete="off" autocapitalize="none" required></label><button class="btn sun full">Entrar con mi invitación</button></form></main>`);
}
function aceptarInvitacion(txt) { const { enlace, yo } = leerInvitacion(txt); borrarTodo(); D.enlace = enlace; D.yo = yo; D.estado = 'espera'; guardar(); location.replace('#/hoy'); sincronizar(); }
const TEMAS = [['', 'Automático'], ['light', 'Claro'], ['dark', 'Oscuro']];
const temaActual = () => { try { return localStorage.getItem('casa-tema') || ''; } catch { return ''; } };
function ponerTema(t) { t ? document.documentElement.dataset.theme = t : delete document.documentElement.dataset.theme; try { localStorage.setItem('casa-tema', t); } catch { /* solo esta vez */ } }
function vistaAjustes() {
  const admin = D.yo.rol === 'admin', con = D.enlace;
  paint(`<header class="top"><div class="row"><button class="icon-btn" data-a="ir" data-v="hoy" aria-label="Regresar">${icon('left')}</button><h1>Ajustes</h1></div>${barraEstado()}</header><main class="page">
    ${D.aviso ? `<p class="err">${esc(D.aviso)}</p>` : ''}
    ${D.demo ? '<section class="card stackv"><h2>Estás viendo un ejemplo</h2><button class="btn main full" data-a="salir-ya">Salir del ejemplo</button></section>' : con ? `<section class="card stackv"><h2>Datos compartidos</h2><p class="dim">Guardados en ${esc(con.repo)}, tu repositorio privado.${pendientes() ? ' Hay cambios por enviar.' : ''}</p><button class="btn full" data-a="sync">${icon('cloud', 20)}Actualizar ahora</button>${admin ? '<button class="btn full" data-a="invitar-admin">Usar mi cuenta en otro celular</button><button class="btn full" data-a="ir" data-v="conectar">Cambiar la clave</button>' : ''}</section>`
    : admin ? `<section class="card stackv"><h2>Compartir con tu equipo</h2><p class="dim">Hoy los datos están solo en este teléfono. Conéctalos una vez para que cada quien use el suyo.</p><button class="btn main full" data-a="ir" data-v="conectar">${icon('link', 20)}Conectar</button></section>` : ''}
    <section class="card stackv"><h2>Tema</h2><div class="chips">${TEMAS.map(([k, n]) => `<button class="chip" data-a="tema" data-v="${k}" aria-pressed="${temaActual() === k}">${n}</button>`).join('')}</div></section>
    <section class="card stackv"><h2>Poner en la pantalla de inicio</h2><p><b>iPhone:</b> en Safari toca Compartir y luego Agregar a inicio. Al abrirla por primera vez, pega ahí tu invitación.</p><p><b>Android:</b> en Chrome abre el menú y toca Instalar app o Agregar a la pantalla principal.</p></section>
    ${D.demo ? '' : `<button class="btn bad full" data-a="salir">${S.seguro ? (con && !pendientes() ? 'Toca otra vez para salir' : 'Se borrarán los datos de este teléfono. Toca otra vez') : 'Salir y borrar este teléfono'}</button>`}<p class="sm dim">Versión ${VERSION}</p></main>`);
}
function vistaConectar(err = '', repo = D.enlace?.repo || '') {
  paint(`<header class="top"><div class="row"><button class="icon-btn" data-a="ir" data-v="ajustes" aria-label="Regresar">${icon('left')}</button><h1>Conectar datos</h1></div></header><main class="page"><form data-s="conectar" class="stackv" style="gap:18px">${err ? `<p class="err">${esc(err)}</p>` : ''}
    <ol class="pasos"><li><b>Crea el repositorio privado.</b> Déjalo en Private y toca Create repository.<br><a class="btn" style="margin-top:8px" href="${LINK_REPO}" target="_blank" rel="noopener">Crear casa-datos</a></li>
    <li><b>Crea la clave.</b> En Repository access elige <b>Only select repositories</b> y marca solo casa-datos. En Permissions, <b>Contents</b> debe decir <b>Read and write</b>. Toca Generate token y cópiala.<br><a class="btn" style="margin-top:8px" href="${LINK_CLAVE}" target="_blank" rel="noopener">Crear la clave</a></li><li><b>Pega los datos aquí.</b></li></ol>
    <label class="f">Repositorio<input id="repo" name="repo" value="${esc(repo)}" placeholder="tu-usuario/casa-datos" autocapitalize="none" autocomplete="off" required></label><label class="f">Clave<input id="clave" name="clave" type="password" autocomplete="off" placeholder="github_pat_..." required></label>
    <p class="note" style="margin:0">Quien tenga una invitación puede leer y cambiar los datos de la casa. Mándala solo a tu equipo. Si alguien deja de trabajar contigo, borra la clave en GitHub, crea otra y vuelve a invitar.</p><button class="btn main full">Conectar</button></form></main>`);
}
function hojaInvitar(yo, nombre) {
  if (!D.enlace) { ir('conectar'); return toast('Primero conecta los datos'); }
  const url = invitacion(yo), msg = `Hola, ${nombre}. Con este enlace ves tus tareas de la casa. Es personal, no lo compartas: ${url}`;
  openSheet({ title: `Invitar a ${nombre}`, url, body: () => `<p>Mándale este enlace. Al abrirlo entra directo a sus tareas.</p><textarea id="url" readonly aria-label="Enlace">${esc(url)}</textarea><a class="btn main full" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">Mandar por WhatsApp</a><button type="button" class="btn full" data-a="copiar">Copiar enlace</button><p class="sm dim">El enlace incluye la clave de los datos. No lo publiques.</p>`, save: () => {} });
}
