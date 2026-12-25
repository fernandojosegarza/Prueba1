# Casa en orden

App web instalable (PWA) para organizar las tareas de la casa.

**App:** https://fernandojosegarza.github.io/Prueba1/

- **Administrador:** cuestionario, plan recomendado, calendario, tareas hechas, reportes y equipo.
- **Empleada:** ve sus tareas 3 días antes y 3 después, marca lo terminado, cuánto tardó y por qué algo no se pudo.
- **Juntas:** una tarea puede ser de varias personas; se programa cuando todas están libres y una marca vale para todas.
- **Posponer:** si la ropa sigue húmeda, se elige en cuánto regresar y el resto del día se recorre.
- **Descansos:** la comida y un descanso continuo antes y otro después quedan libres, y se calcula el trabajo efectivo.
- **Perfiles:** el horario y las tareas de una persona se pueden pasar a otra; el historial se conserva.
- **Tiempos de espera:** mientras la lavadora trabaja se programan otras tareas y luego el regreso por la ropa.

HTML, CSS y JavaScript planos: sin dependencias, compilación ni servidor.

## Dónde están los datos

En cada teléfono (localStorage) y, si se conecta, en **otro repositorio privado** de GitHub (`casa-datos`). La app se actualiza cada 20 segundos mientras está abierta y funciona sin internet; los cambios se envían al recuperar la señal.

La clave de GitHub **nunca va en este repositorio**. Se guarda en cada teléfono y viaja en el enlace de invitación. Debe ser una clave *fine-grained* con acceso solo a `casa-datos` y permiso *Contents: Read and write*.

Quien tenga una invitación puede leer y cambiar todos los datos de la casa: los portales separan pantallas, no son una barrera de seguridad. Si alguien se va, borra la clave en GitHub, crea otra y vuelve a invitar.

## Archivos

- `index.html`: carcasa. `css/estilo.css`: diseño, temas claro y oscuro
- `js/app.js`: rutas, eventos y arranque. `js/v-*.js`: una sección por archivo. `js/hojas.js`: formularios
- `js/data-actividades.js`: catálogo y reglas de recomendación. Los tiempos son estimaciones propias, editables en la app
- `js/plan.js`: acomodo del día. `js/sync.js`: datos y sincronización
- `sw.js`, `manifest.webmanifest`, `icons/`, `fonts/`: instalación y uso sin internet

## Al publicar una versión

1. Sube el número en `sw.js`, en `VERSION` de `js/app.js` y en los `?v=` de `index.html`.
2. Antes de un cambio grande, respalda en una rama.
3. Corre `node --test tests/*.test.mjs` y revisa en 360 px, 390 px y escritorio, en ambos temas y sin conexión.

La versión anterior, con servidor Node.js, está en la rama `respaldo-servidor`.
