# Casa en orden (beta)

Aplicación web para planear y dar seguimiento a las actividades del hogar.

**Administrador:** contesta un cuestionario, recibe un plan recomendado, lo edita y ve reportes de lo hecho, lo pendiente, los tiempos y los comentarios. Puede tener varias personas en su equipo.

**Empleada:** entra con usuario y PIN, ve sus actividades de hoy, de 3 días antes y de 3 días después, marca lo terminado, registra cuánto tardó y explica lo que no se pudo.

**Tiempos de espera:** mientras la lavadora o la secadora trabajan, el planeador programa otras actividades y después el regreso por la ropa. No encima dos cargas en la misma máquina.

## Correr

Requiere Node.js 22.13 o más reciente. No hay dependencias que instalar.

```bash
npm start        # http://localhost:3000
npm test         # pruebas automáticas
npm run demo     # genera docs/index.html, la demo de GitHub Pages
```

| Variable | Uso | Predeterminado |
|---|---|---|
| `PORT` | Puerto | `3000` |
| `DB_FILE` | Archivo SQLite | `data/casa.db` |

## Publicar

Necesita un servicio que corra Node.js, con **disco persistente** para `DB_FILE` y **HTTPS**. GitHub Pages solo sirve para la demo (`docs/`), porque aloja archivos estáticos: ahí los datos se quedan en cada navegador. Usa una sola instancia: los datos se mantienen en memoria y se respaldan en SQLite.

## Estructura

- `core/catalog.js`: actividades y reglas de recomendación
- `core/planner.js`: acomodo del día y tiempos de espera
- `core/api.js`: reglas de negocio y permisos
- `server.js`: HTTP, sesiones y base de datos
- `public/`: interfaz

## Límites de la beta

- No hay recuperación de contraseña del administrador ni verificación de correo.
- No envía notificaciones.
- El registro de administradores está abierto a quien tenga la dirección. Cada casa solo ve sus propios datos.
- El calendario se planea con 7 días de anticipación y no se reacomoda solo si alguien se atrasa.
