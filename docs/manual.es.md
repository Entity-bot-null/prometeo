# Manual

English version: [manual.md](manual.md). Las dos versiones dicen lo mismo; un cambio en una se hace
también en la otra, en el mismo pull request.

Cómo funciona este proyecto y todos los comandos que trae, área por área. Explica; para saber **qué
hacer a continuación**, en orden, sigue la guía paso a paso: [step-by-step.es.md](step-by-step.es.md)
(en inglés: [step-by-step.md](step-by-step.md)). Las demás páginas de `docs/` contienen los detalles.

Convenciones:

- Los comandos se ejecutan desde la raíz del proyecto; en Windows, en Git Bash. `pnpm <script>`
  ejecuta un script de la raíz; `pnpm --filter <paquete> <script>` ejecuta uno de los scripts
  propios de un paquete.
- Lo que va entre `<ángulos>` es un valor que sustituyes. `OWNER/REPO` es tu repositorio de GitHub.
- **REQUIERE CONFIGURACIÓN** marca lo que solo tu proyecto puede decidir o aportar: búscalo en el
  repositorio (`git grep -n "REQUIERE CONFIGURACIÓN"`) para ver lo que sigue pendiente.

## Contenido

- [Qué es este proyecto](#qué-es-este-proyecto)
- [Antes de empezar](#antes-de-empezar)
- [Crea un proyecto a partir de la plantilla](#crea-un-proyecto-a-partir-de-la-plantilla)
- [El trabajo diario](#el-trabajo-diario)
  <!-- prometeo:begin api -->
- [La API del producto](#la-api-del-producto)
  <!-- prometeo:end api -->
  <!-- prometeo:begin web -->
- [La app web](#la-app-web)
  <!-- prometeo:end web -->
  <!-- prometeo:begin mobile -->
- [La app móvil](#la-app-móvil)
  <!-- prometeo:end mobile -->
  <!-- prometeo:begin landing -->
- [La landing](#la-landing)
  <!-- prometeo:end landing -->
  <!-- prometeo:begin audit -->
- [Audit Hub](#audit-hub)
  <!-- prometeo:end audit -->
  <!-- prometeo:begin site -->
- [El sitio de portafolio](#el-sitio-de-portafolio)
  <!-- prometeo:end site -->
  <!-- prometeo:begin api,audit -->
- [Entorno y configuración](#entorno-y-configuración)
  <!-- prometeo:end api,audit -->
- [Despliegue](#despliegue)
  <!-- prometeo:begin api,audit -->
- [Operaciones](#operaciones)
  <!-- prometeo:end api,audit -->
- [Ajustes del repositorio](#ajustes-del-repositorio)
- [CI/CD](#cicd)
- [Mantener el proyecto al día](#mantener-el-proyecto-al-día)
- [Referencia de comandos](#referencia-de-comandos)
- [Cuando algo falla](#cuando-algo-falla)
- [Apéndice: puertos, cuentas y documentos](#apéndice-puertos-cuentas-y-documentos)

## Qué es este proyecto

Un monorepo de pnpm y Turborepo creado a partir de Prometeo, una plantilla para proyectos web,
móviles, de auditoría y de portafolio. Un proyecto conserva solo las apps del perfil con el que se creó;
`pnpm prometeo status` muestra ese perfil y sus targets. Este proyecto contiene:

- **Herramientas compartidas** en la raíz: los hooks de Git, las puertas de calidad, CI/CD, los
  ajustes de la cadena de suministro, las suites de navegador (`e2e/`) y el comando
  `pnpm prometeo` (`tooling/prometeo/`).
  <!-- prometeo:begin api,audit -->
- **El lado servidor**, compartido por las APIs: los contratos (`openapi/`), los despliegues en
  servidor (`deploy/`), Terraform (`infra/`), los dashboards y las reglas de alerta
  (`observability/`), los servicios de desarrollo (`docker-compose.yml`).
  <!-- prometeo:end api,audit -->
  <!-- prometeo:begin api -->
- **La API del producto**, el paquete `api` en `apps/api`: NestJS, PostgreSQL y Redis. Solo
  identidad (cuentas, sesiones, alta, recuperación de contraseña, roles, invitaciones, borrado de
  cuenta); tus funcionalidades le añaden módulos. Genera el contrato `openapi/api.json`.
  <!-- prometeo:end api -->
  <!-- prometeo:begin web -->
- **La app web**, el paquete `web` en `apps/web`: una single-page app de React (Vite, React Router)
  servida bajo `/app/`, tipada a partir de `openapi/api.json`.
  <!-- prometeo:end web -->
  <!-- prometeo:begin mobile -->
- **La app móvil**, el paquete `mobile` en `apps/mobile`: una app de Expo (SDK 58) para Android e
  iOS, tipada a partir de `openapi/api.json`, compilada y publicada con EAS; la API le envía sus
  notificaciones push.
  <!-- prometeo:end mobile -->
  <!-- prometeo:begin landing -->
- **La landing**, el paquete `landing` en `apps/landing`: el sitio público (Astro), en inglés y en
  español, sin JavaScript en el cliente; la sirve la imagen web pública (`deploy/web-image/`).
  <!-- prometeo:end landing -->
  <!-- prometeo:begin audit -->
- **Audit Hub**: su API (`audit-api` en `apps/audit-api`), su panel de administración
  (`audit-panel` en `apps/audit-panel`), el contrato de eventos y los conectores
  (`packages/audit-*`). Genera `openapi/audit-api.json`. Sus propias guías empiezan en
  [audit/operations.md](audit/operations.md).
  <!-- prometeo:end audit -->
  <!-- prometeo:begin site -->
- **El sitio de portafolio**, el paquete `site` en `apps/site`: un portafolio estático (Astro), en
  inglés y español, sin JavaScript en el cliente; publicado en GitHub Pages o servido por su propia
  imagen de nginx. Un proyecto propio, sin API y sin servidor.
  <!-- prometeo:end site -->

La estructura, los targets, los perfiles y las reglas que sigue cada cambio:
[monorepo.md](monorepo.md).
<!-- prometeo:begin mobile -->

Lo que incluye el stack de la app móvil y lo que deja fuera a propósito:
[adr/0001-stack.md](adr/0001-stack.md).

<!-- prometeo:end mobile -->

## Antes de empezar

Las herramientas, con la versión que espera el proyecto:

- **Node.js** 24.15 o posterior, o 26 y posteriores (`.nvmrc`): nvm, fnm o el instalador oficial.
- **pnpm** 12.5.1 (`packageManager`): `corepack enable` una vez; desde Node.js 25, instala antes
  Corepack (`npm install -g corepack`).
- **Git**, una versión actual. En Windows, Git for Windows: trae Git Bash y `openssl`.
- **Docker**: las imágenes de producción, `pnpm sast` y `pnpm lint:workflows`.
  <!-- prometeo:begin api,audit -->
- **Docker Compose** v2: los servicios de desarrollo, `pnpm iac:check` y
  `pnpm observability:check`.
  <!-- prometeo:end api,audit -->
- **GitHub CLI** (`gh`): los ajustes del repositorio y los workflows.
- **Chromium para Playwright**, para las suites de navegador: `pnpm exec playwright install chromium`,
  una vez por máquina.
  <!-- prometeo:begin api,audit -->
- **Terraform** 1.17 (opcional): solo para crear los servidores en DigitalOcean.
  <!-- prometeo:end api,audit -->
  <!-- prometeo:begin mobile -->
- **Android Studio** con el Android SDK, un emulador y **JDK 17**: las builds de Android.
- **Xcode** (solo macOS), la versión que pide el SDK de Expo: las builds de iOS y el simulador.
- **EAS CLI**, `npm install -g eas-cli` (o `pnpm dlx eas-cli`), que se ejecuta en `apps/mobile`:
  builds, credenciales, actualizaciones. No es una dependencia del proyecto (expo-doctor la rechaza).
- **Maestro** 2.10, la versión que fija CI: los flujos end-to-end de la app móvil.
  <!-- prometeo:end mobile -->

En Windows, Git Bash reescribe las rutas que empiezan por `/` cuando se las pasa a `docker`: pon
`MSYS_NO_PATHCONV=1` delante de esos comandos. Docker Desktop tiene que estar en marcha antes de
cualquier comando que use Docker.
<!-- prometeo:begin mobile -->

Las builds nativas de Android en Windows necesitan además, en esa máquina, una ruta de proyecto
corta, las rutas largas de Windows y un `node_modules` hoisted ([testing.md](testing.md#end-to-end));
WSL 2 o las builds de EAS lo evitan.
<!-- prometeo:end mobile -->

## Crea un proyecto a partir de la plantilla

Una vez por proyecto, en este orden. La [guía rápida](quick-start.es.md) es la versión corta; la
[guía paso a paso](step-by-step.es.md) recorre lo mismo con una comprobación después de cada paso.

### Obtén el código

En GitHub, el repositorio de Prometeo → **Use this template → Create a new repository** (puede ser
privado), y después clónalo: `gh repo clone OWNER/REPO`. Conserva el único commit de la plantilla:
el primer push lo amplía.

### Elige un perfil

`pnpm prometeo init` pregunta en un menú qué tendrá el proyecto, y cada opción trae lo que
necesita: **Mobile app** (con la API y las páginas de la landing que exigen las tiendas), **Web
app** (con la API), **Landing page** (el sitio público con su presentación), **Audit Hub**,
**Portfolio**. Flechas para moverte, espacio para seleccionar (o el número de la opción), Enter
para confirmar, Esc para salir. La selección se guarda como un perfil:

| Perfil           | Conserva                  | Para                                                                   |
| ---------------- | ------------------------- | ---------------------------------------------------------------------- |
| `app`            | api, mobile, landing      | una app móvil, con las páginas que piden las tiendas                   |
| `web`            | api, web                  | una app web, `/` la abre                                               |
| `landing`        | landing, marketing        | un sitio público solo                                                  |
| `platform`       | api, web, mobile, landing | una API con las dos apps                                               |
| `<app>-landing`  | lo mismo, y marketing     | `web-landing`, `app-landing`, `platform-landing`: con su sitio público |
| `<perfil>-audit` | lo mismo, y audit         | cualquiera de esos con su propio Audit Hub                             |
| `audit`          | audit                     | una instancia de Audit Hub, sola                                       |
| `site`           | site                      | un portafolio estático, solo                                           |
| `full`           | todos los targets         | la propia plantilla                                                    |

Los clientes del producto se combinan: la app web, la app móvil o las dos, siempre con la API del
producto; la app móvil conserva siempre las páginas obligatorias de la landing (política de
privacidad, borrado de cuenta, sus archivos de enlaces), y la landing page añade la presentación
(`marketing`). Audit Hub funciona solo, o integrado en un producto (los perfiles `-audit`), donde
sus conectores pueden auditar las propias apps del producto. El sitio de portafolio funciona
siempre solo.

```sh
pnpm prometeo init                                       # el menú: elige, revisa el plan, aplícalo
pnpm prometeo profiles                                   # los perfiles y sus targets
pnpm prometeo check --profile <profile>                  # lo que un proyecto de ese perfil aún mencionaría
pnpm prometeo check --all                                # lo mismo, para cada conjunto que permiten los requisitos
pnpm prometeo init --profile <profile> --name <package> --dry-run   # lo que borraría
pnpm prometeo init --profile <profile> --name <package>  # da forma al proyecto sin el menú
pnpm prometeo status                                     # el perfil y los targets de este proyecto
pnpm prometeo check                                      # lo que aún menciona un target eliminado
pnpm prometeo remove <target>...                         # elimina más targets más adelante
```

`init` se ejecuta con el árbol de trabajo limpio (haz commit o stash antes, o usa `--force`). El
menú pregunta después el nombre del proyecto (el del paquete raíz; Enter lo conserva) e imprime un
resumen del plan con el mismo comando sin el menú; `--profile` y `--targets` listan cada ruta.
Pregunta antes de aplicar nada (`--yes` se salta la pregunta). Después borra las apps, las
carpetas, los scripts de la raíz y los bloques marcados de cada target que queda fuera, renombra
el paquete raíz (`--name`), escribe `prometeo.json`, ejecuta `pnpm install` para actualizar el
lockfile y, con una API, `pnpm contract` para regenerar los contratos y los tipos de los clientes
(salvo con `--no-install`), formatea con Prettier los archivos que cambió y termina con
`The project is consistent.` Haz commit del resultado.
`--targets mobile,web` toma una lista explícita en lugar de un perfil, y trae lo que necesita cada
target (`web` y `mobile` traen `api`, `mobile` trae `landing`, `marketing` trae `landing`); solo se
rechaza `api` sin un cliente. `remove` se lleva con un target los que lo necesitan. Un target
eliminado no se puede volver a añadir. Detalles: [monorepo.md](monorepo.md#profiles).

### Renómbralo (REQUIERE CONFIGURACIÓN)

Lo que lleva el nombre de la plantilla o un marcador de posición:

- El `package.json` de la raíz: `name` (lo hace `--name`) y `description`.
- `README.md`: el título y el primer párrafo.
- `SECURITY.md`: el contacto privado para reportar vulnerabilidades y los plazos de respuesta.
- `.github/CODEOWNERS`: usuarios o equipos reales en lugar de los marcadores, sin comentar.
- `LICENSE`: la licencia MIT de Prometeo; sustitúyela por la de tu proyecto.
  <!-- prometeo:begin api -->
- `apps/api/src/openapi/openapi.ts`: el título de la API (`.setTitle('API')`), y después
  `pnpm contract`.
  <!-- prometeo:end api -->
  <!-- prometeo:begin web -->
- `apps/web/index.html`: el `<title>`, la meta description y `lang`.
  <!-- prometeo:end web -->
  <!-- prometeo:begin mobile -->
- `apps/mobile/app.config.ts`, el bloque `APP`: nombre, slug, identificador, esquema de URL,
  colores (el proyecto de EAS y el dominio de los enlaces vienen después); el `APP_ID` y el `SCHEME`
  de los flujos de Maestro (`apps/mobile/.maestro/`); los iconos y la splash en
  `apps/mobile/assets/images/`.
  <!-- prometeo:end mobile -->
  <!-- prometeo:begin landing -->
- `apps/landing/src/lib/site.ts`: `SITE_NAME` y `PRIVACY_EMAIL`; `apps/landing/public/`: el icono
  (`favicon.svg`) y la imagen para compartir (`og.png`, 1200 × 630).
  <!-- prometeo:end landing -->
  <!-- prometeo:begin audit -->
- Audit Hub conserva sus propios nombres (los paquetes, los títulos del panel y de la API): cambia
  solo los contactos de arriba.
  <!-- prometeo:end audit -->

Los paquetes del workspace conservan sus nombres (las apps sin scope, las librerías `@prometeo/*`):
son privados y no hace falta renombrarlos.

### Instala

```sh
corepack enable        # una vez por máquina (Node.js 25 o posterior: antes npm install -g corepack)
pnpm install
```

Instala todos los paquetes y los hooks de Git (Husky pone `core.hooksPath` en `.husky/_`), y genera
el código que necesitan los paquetes (el cliente de Prisma de cada API). Rechaza las versiones de
Node.js fuera de `engines`, los paquetes publicados hace menos de siete días (`minimumReleaseAge`) y
los scripts de instalación que nadie ha revisado ([Cuando algo falla](#cuando-algo-falla)).

<!-- prometeo:begin api,audit -->

### Crea los ficheros de entorno

Todo `.env` se queda en tu máquina: `.gitignore`, el hook de pre-commit y los escaneos de secretos
los rechazan. Cada `.env.example` documenta todas las variables de su fichero.

```sh
cp .env.example .env   # los puertos que publica Docker Compose; los valores por defecto sirven
```

Después, un fichero por cada app que lo necesite.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

La API del producto necesita un valor para arrancar, su secreto de firma de tokens:

```sh
cp apps/api/.env.example apps/api/.env
openssl rand -hex 32   # pégalo después de JWT_ACCESS_SECRET= en apps/api/.env
```

El fichero ya apunta la API al PostgreSQL, el Redis y el Mailpit locales, con el alta pública
activada. Sin Redis, borra `REDIS_URL`, `REDIS_REQUIRED`, `RATE_LIMIT_STORE` y `CACHE_STORE`; sin
correo, `MAIL_SMTP_URL` y `SIGN_UP_ENABLED` (el alta necesita correo).
<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

La API de Audit Hub necesita su propio secreto de firma de tokens:

```sh
cp apps/audit-api/.env.example apps/audit-api/.env
openssl rand -hex 32   # pégalo después de JWT_ACCESS_SECRET= en apps/audit-api/.env
```

Fuera de producción, `AUDIT_SECRETS_KEY` y `AUDIT_INTEGRITY_KEY` se derivan de él, con un aviso; un
servidor necesita los suyos ([audit/operations.md](audit/operations.md#environment-variables)).
<!-- prometeo:end audit -->
<!-- prometeo:begin mobile -->

La app móvil lee su configuración pública de `apps/mobile/.env`; el ejemplo la apunta a la API
local (`EXPO_PUBLIC_API_URL=http://localhost:3070`):

```sh
cp apps/mobile/.env.example apps/mobile/.env
```

Todo valor `EXPO_PUBLIC_*` se compila dentro de la app y cualquiera puede leerlo: nunca un secreto.
<!-- prometeo:end mobile -->

<!-- prometeo:begin api,audit -->

Las demás apps no necesitan `.env`: nada lo lee. Su `.env.example` lista los pocos ajustes que toman
del entorno del comando ([Entorno y configuración](#entorno-y-configuración)).

### Crea las bases de datos

Un único PostgreSQL en Docker contiene todas las bases de datos del proyecto; Mailpit y Redis
también se comparten.

```sh
pnpm services:up       # los servicios que necesitan las APIs, solo en 127.0.0.1, esperando a que estén sanos
```

Arranca PostgreSQL y Mailpit, que usan todas las APIs.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

Con la API del producto arranca también Redis, que el `.env` de la API activa.
<!-- prometeo:end api -->

<!-- prometeo:begin api,audit -->

Después, la base de datos de cada API.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

La base de datos de la API del producto (`app`), con las dos cuentas de desarrollo:

```sh
pnpm db:migrate --app api
pnpm db:seed --app api
```

El seed muestra `admin admin@example.com` y `member member@example.com`; sus contraseñas son
`admin-password` y `member-password`. Son públicas: el seed se niega en producción y con cualquier
base de datos fuera de esta máquina, y no se siembra nada más (la API trae solo identidad).
<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

La base de datos de Audit Hub (`audit`; `db:migrate` la crea si falta), con sus cuentas de
desarrollo:

```sh
pnpm db:migrate --app audit-api
pnpm db:seed --app audit-api
```

El seed muestra cuatro cuentas, una por rol (`admin@example.com` / `admin-password`, `auditor@…`,
`viewer@…`, `member@…`), y el segundo factor que comparten: la clave
`JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP`, para una app de autenticación ("introducir una clave", basada en
tiempo), o `pnpm dev:totp` para el código del momento.
<!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

`--app` nombra la API; con una sola API en el proyecto se puede omitir. El volumen de PostgreSQL se
crea con las bases de datos de desarrollo y de test (`deploy/local/db-init.sh` las lista); las de
end-to-end (`<db>_e2e`) las crean sus suites. A un volumen creado antes de que se añadiera una base
de datos le falta esa base: `docker compose down --volumes` (borra los datos de desarrollo) o créala
a mano, `docker compose exec db psql -U app -c 'CREATE DATABASE <name> OWNER app'`.

<!-- prometeo:end api,audit -->

### Ejecútalo

```sh
pnpm dev
```

Arranca los servicios que necesitan las APIs si están parados, después los servidores de
desarrollo de las apps de este proyecto con recarga en vivo, y muestra un recuadro con sus
direcciones bajo los logs, de nuevo tras cada reinicio de una API. `pnpm dev --only <app>[,<app>]`
arranca solo algunas (y los servicios solo cuando una es una API); `--no-services` se salta Docker.
`Ctrl+C` detiene los servidores. Las direcciones:
<!-- prometeo:begin api -->

**La API del producto**: `http://127.0.0.1:3070/api`, su documentación (Swagger UI, nunca en
producción) en `/api/docs`, sus sondas en `/api/health/live` y `/api/health/ready`. Su primera línea
de log dice qué integraciones están activas:
`Starting release unversioned in development: tracing and metrics off, error tracking off, Redis on, email on`.
Inicia sesión con las cuentas de arriba.
<!-- prometeo:end api -->
<!-- prometeo:begin web -->

**La app web**: `http://localhost:5170/app/`. Su servidor de desarrollo reenvía `/api` a la API,
así que el navegador habla con un solo origen, como en producción.
<!-- prometeo:end web -->
<!-- prometeo:begin landing -->

**La landing**: `http://localhost:4370`, en español en `/es/`.
<!-- prometeo:end landing -->
<!-- prometeo:begin audit -->

**Audit Hub**: el panel en `http://localhost:5171`, su API en `http://127.0.0.1:3071/api` (Swagger
en `/api/docs`). Inicia sesión con una cuenta del seed y el código de la clave compartida. Las
páginas de administración están vacías hasta que las aplicaciones envían eventos: `pnpm dev:demo`,
una vez, mientras corre `pnpm dev`, registra tres aplicaciones de demostración y envía tres semanas
de su actividad, con algunos ataques que levantan alertas en menos de cinco minutos.
<!-- prometeo:end audit -->
<!-- prometeo:begin mobile -->

**La app móvil** se ejecuta aparte, porque Metro es interactivo:
[Ejecútala en un dispositivo](#ejecútala-en-un-dispositivo).
<!-- prometeo:end mobile -->
<!-- prometeo:begin site -->

**El sitio de portafolio**: `http://localhost:4371`, en español en `/es/`, recargado en cada
cambio ([El sitio de portafolio](#el-sitio-de-portafolio)).

<!-- prometeo:end site -->
<!-- prometeo:begin api,audit -->

Todo correo que envía una API en local llega a **Mailpit**, `http://localhost:8070`; nada sale de
la máquina. `pnpm db:down` detiene los servicios (sus datos se quedan en volúmenes de Docker).

<!-- prometeo:end api,audit -->

### Comprueba que pasan todas las puertas

Una vez ahora, para saber que la máquina está preparada como CI:

```sh
pnpm verify              # formato, lint, tipos, tests con cobertura, build, presupuestos, seguridad
pnpm test:scripts        # los tests propios de los scripts del repositorio
pnpm test:e2e            # las suites de navegador, sobre las apps compiladas (las compila antes)
pnpm sast                # Semgrep (Docker)
pnpm lint:workflows      # actionlint, zizmor, shellcheck (Docker)
```

Lo que muestra cada comando cuando pasa:
[step-by-step.es.md](step-by-step.es.md#comprueba-que-pasan-todas-las-puertas).
<!-- prometeo:begin api,audit -->

Las propias del lado servidor, y después los stacks parecidos a producción
([más abajo](#los-stacks-parecidos-a-producción)):

```sh
pnpm test:integration    # cada API contra PostgreSQL, Redis y Mailpit (servicios arrancados)
pnpm observability:check # dashboards y reglas de alerta, tests de promtool (Docker)
pnpm iac:check           # Terraform, TFLint, Trivy, cloud-init, los roles de la base de datos (Docker)
```

<!-- prometeo:end api,audit -->
<!-- prometeo:begin mobile -->

Los flujos end-to-end de la app móvil se ejecutan en un emulador:
[Los tests de la app móvil](#los-tests-de-la-app-móvil).
<!-- prometeo:end mobile -->

## El trabajo diario

### Empieza el día

```sh
git switch main && git pull
pnpm install             # cuando cambió el lockfile
pnpm dev
```

<!-- prometeo:begin api,audit -->

Cuando alguien añadió una migración, aplícala antes de `pnpm dev`: `pnpm db:migrate --app <api>`.

<!-- prometeo:end api,audit -->

### De una rama a main

1. Una rama: `git switch -c <type>/<description>` (tipos: `feat`, `fix`, `chore`, `docs`,
   `refactor`, `test`, `ci`, `build`, `perf`, `hotfix`, `release`).
1. El cambio, código y tests juntos, siguiendo la receta de [how-to.md](how-to.md) para su tipo.
1. `pnpm verify` (y `pnpm test:integration`, cuando el proyecto tiene una API y cambió).
1. Haz commit con un mensaje de Conventional Commits, `feat(<area>): <what>`
   ([CONTRIBUTING.md](../CONTRIBUTING.md#commits)). Los hooks: `pre-commit` (ficheros en el stage:
   ningún `.env`, escaneo de secretos, lint con correcciones, formato), `commit-msg` (commitlint),
   `pre-push` (ningún push a `main`, el nombre de la rama, `pnpm typecheck`, `pnpm test`).
1. `git push -u origin HEAD`, `gh pr create --fill`: la plantilla del pull request pregunta qué y
   por qué, cómo se probó y el impacto en la release.
1. **Squash and merge** cuando **CI passed** y **Conventions** están en verde y un revisor lo ha
   aprobado.

<!-- prometeo:begin api,audit -->

### Bases de datos y migraciones

Cada API es dueña de su base de datos y de su esquema de Prisma; los comandos de la raíz aceptan
`--app`:

```sh
pnpm db:migrate --app <api> --name <name>   # una migración a partir de los cambios del esquema, aplicada; cliente regenerado
pnpm db:deploy --app <api>                  # solo las migraciones con commit, como hace una release
pnpm db:seed --app <api>                    # las cuentas de desarrollo (solo bases de datos locales)
pnpm db:up                                  # PostgreSQL solo
pnpm db:down                                # detiene todos los servicios (los datos se quedan)
```

`<api>` es el paquete de la API; con una sola API en el proyecto, `--app` se puede omitir.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

`api` es la API del producto: su esquema `apps/api/prisma/schema.prisma`, su base de datos `app`.
<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

`audit-api` es la de Audit Hub: su esquema `apps/audit-api/prisma/schema.prisma`, su base de datos
`audit`.
<!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

Haz commit de cada migración; nunca edites una que ya se aplicó, y un paso que elimina o renombra
lo que lee la versión en marcha necesita su razón `-- contract:`
([database.md](database.md#expand-and-contract)).

### Los contratos

Las APIs generan sus contratos a partir de sus controladores y sus esquemas de Zod, y cada cliente
genera sus tipos a partir del contrato de su API. Después de un cambio en las rutas o los esquemas
de una API:

```sh
pnpm contract
```

Regenera, para cada API del proyecto, su documento OpenAPI y después los tipos de sus clientes
(`src/api/schema.d.ts` en cada app cliente).

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

El documento de la API del producto es `openapi/api.json`.
<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

El de Audit Hub es `openapi/audit-api.json`, después de los JSON Schemas de su contrato de eventos
(`packages/audit-contract/schema/`).
<!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

Haz commit de lo que cambió; nunca los edites a mano. El spec de deriva de cada API y el typecheck
de cada cliente fallan con un contrato que ya no coincide ([openapi/README.md](../openapi/README.md)).
Los cambios son aditivos: los clientes antiguos siguen funcionando
([api-conventions.md](api-conventions.md)).

<!-- prometeo:end api,audit -->

### Tests

Las suites, cada una junto a su código ([testing.md](testing.md) explica cómo escribirlas):

- `pnpm test` (Vitest, o Jest donde un paquete lo usa): los tests unitarios y de componentes de
  todos los paquetes, incluidos los specs de deriva de OpenAPI. `pnpm test:coverage` añade los
  umbrales, con los informes en `apps/*/coverage/`.
  <!-- prometeo:begin api,audit -->
- `pnpm test:integration`: cada API por HTTP contra PostgreSQL, Redis y Mailpit, en su base de datos
  de test (`<db>_test`); con los servicios arrancados.
  <!-- prometeo:end api,audit -->
- `pnpm test:e2e`: las suites de navegador (Playwright), cada una con los servidores que necesita,
  sobre las apps que compila antes; con los servicios arrancados para las suites con API.
  `E2E_SUITES=<suite>[,<suite>]` ejecuta solo algunas.
- `pnpm test:scripts`: los tests de los scripts del repositorio (`scripts/`, `tooling/`, los
  `scripts/` de las apps y los paquetes).
- `pnpm --filter <package> test:watch`: un paquete en modo watch;
  `pnpm --filter <package> exec vitest run <path>`, una carpeta.
  <!-- prometeo:begin api -->
- API del producto: `apps/api/src/**/*.spec.ts` (sin base de datos), `*.int.spec.ts` (integración,
  con la matriz de autorización de cada registro con dueño).
  <!-- prometeo:end api -->
  <!-- prometeo:begin web -->
- App web: `apps/web/src/**/*.spec.ts(x)`; su suite de navegador, `E2E_SUITES=web` (la app
  compilada en `vite preview` en el 4173 y la API compilada en el 3100, sobre `app_e2e`, con un
  seed nuevo en cada ejecución).
  <!-- prometeo:end web -->
  <!-- prometeo:begin mobile -->
- App móvil: `apps/mobile/src/**/*.spec.ts(x)` y `*.int.spec.tsx` (de la pantalla a la API), y los
  flujos de Maestro en un dispositivo ([Los tests de la app móvil](#los-tests-de-la-app-móvil)); los
  enlaces de la app de la imagen web, `E2E_SUITES=app-links` (Docker).
  <!-- prometeo:end mobile -->
  <!-- prometeo:begin landing -->
- Landing: `apps/landing/src/**/*.spec.ts`; su suite de navegador, `E2E_SUITES=landing` (las
  páginas compiladas en el servidor de preview de Astro, 4370).
  <!-- prometeo:end landing -->
  <!-- prometeo:begin audit -->
- Audit Hub: `pnpm --filter audit-api test`, `pnpm --filter audit-panel test`; su suite de
  navegador, `E2E_SUITES=audit` (la API compilada en el 3300 y el panel compilado en el 4273, sobre
  `audit_e2e`); después de un cambio en un conector, `pnpm connector:check`.
  <!-- prometeo:end audit -->
  <!-- prometeo:begin site -->
- Sitio de portafolio: `apps/site/src/**/*.spec.ts` (100 % de cobertura); su suite de navegador,
  `E2E_SUITES=site` (las páginas compiladas en el servidor de vista previa de Astro).
  <!-- prometeo:end site -->
- `pnpm smoke`: comprobaciones de solo lectura de un despliegue o de un stack local
  ([testing.md](testing.md#smoke-test)).

### Lint, tipos y la puerta local

- `pnpm lint` / `pnpm lint:fix`: ESLint en todos los paquetes (cada uno compone su configuración a
  partir de `@prometeo/eslint-config`), después los ficheros propios de la raíz; cero warnings.
- `pnpm typecheck`: la deriva de los contratos, los tipos generados y `tsc` en todos los paquetes,
  después las herramientas de la raíz.
- `pnpm format` / `pnpm format:check`: Prettier.
- `pnpm verify`: todo lo anterior que no necesita servicios, con cobertura, la build, los
  presupuestos y las comprobaciones de seguridad. Ejecútalo antes de cada pull request.

Turborepo ejecuta las tareas de cada paquete en el orden de sus dependencias y las cachea
(`turbo.json`).

### Dependencias

Una dependencia va al paquete que la usa, y el pull request explica por qué:

- la de una app o una librería: `pnpm --filter <package> add <dependency>`;
- la de las herramientas del repositorio: `pnpm add -D -w <dependency>`;
- una que comparten dos o más paquetes vive una sola vez en el catálogo de pnpm (`catalog:` en cada
  `package.json`); `node scripts/catalog.mjs` indica lo que debería moverse allí.
  <!-- prometeo:begin mobile -->
- la de la app móvil, siempre con `pnpm --filter mobile exec expo install <dependency>`: la versión
  que espera el SDK de Expo. Esas se quedan fuera del catálogo.
  <!-- prometeo:end mobile -->

Se rechazan las versiones publicadas hace menos de siete días, los scripts de instalación sin
revisar y las licencias fuera de la política
([CONTRIBUTING.md](../CONTRIBUTING.md#adding-a-dependency)).
<!-- prometeo:begin api -->

## La API del producto

La API de los clientes del producto, en `apps/api`: solo identidad, con las rutas que necesita cada
cliente. No hay ninguna funcionalidad de negocio, tabla ni seed de ejemplo aparte de las cuentas de
desarrollo: tus funcionalidades añaden módulos ([how-to.md](how-to.md#add-an-api-module)), y el
contrato las sigue. Tampoco hay una API sustituta: todos los clientes y todas las suites usan esta.
Sus módulos y capas: [architecture.md](architecture.md).

### Cuentas y administradores

Dos roles, `admin` y `member`. Un administrador lista, cambia y elimina usuarios e invita a personas
por correo; un miembro gestiona su propia cuenta. El alta pública (`SIGN_UP_ENABLED`, desactivada
por defecto; el `.env` local la activa) crea solo miembros, confirmados por correo. Toda cuenta puede
recuperar y cambiar su contraseña, cambiar su correo (confirmado desde la nueva dirección,
reversible desde la antigua) y borrarse a sí misma con su contraseña
(`POST /api/account/deletion`), con todo lo que le pertenece; el único administrador no puede borrar
la suya ([adr/0012-account-deletion.md](adr/0012-account-deletion.md)).

Las cuentas del seed son solo para desarrollo. En cualquier otro sitio, crea una cuenta con su
contraseña por la entrada estándar, nunca en la línea de comandos:

```sh
printf '%s' "$PASSWORD" | pnpm --filter api user:create --email <email> --name <name> --role admin
```

Así se crea el primer administrador; los administradores invitan al resto. En un servidor, el mismo
comando se ejecuta en la imagen de la API
([Crea el primer administrador](step-by-step.es.md#crea-el-primer-administrador)).

### Sesiones

Cada tipo de cliente que tiene el proyecto inicia sesión en rutas propias, y la API conserva solo
las rutas de los clientes que tiene el proyecto
([adr/0014-one-api-for-browser-and-mobile-sessions.md](adr/0014-one-api-for-browser-and-mobile-sessions.md)):

- Cada sesión pertenece al cliente que la inició: un refresh token presentado por otro cliente
  termina su familia de sesiones. Los access tokens llevan su cliente (`cl`), así que una ruta
  pensada para un cliente rechaza los de otro.
  <!-- prometeo:end api -->
  <!-- prometeo:begin web -->
- **Los navegadores** usan `/api/auth/*`: el access token en el cuerpo de la respuesta, el refresh
  token en una cookie httpOnly (`__Host-refresh_token` en producción), que los scripts de la página
  nunca pueden leer.
  <!-- prometeo:end web -->
  <!-- prometeo:begin mobile -->
- **Los teléfonos** usan `/api/mobile/*`: el refresh token en el cuerpo, que la app guarda en el
  Keychain o el Keystore. Esas rutas rechazan a los navegadores (`MobileClientGuard`, 403).
  <!-- prometeo:end mobile -->
  <!-- prometeo:begin api -->
- Todas las demás rutas sirven a cualquier cliente: las capacidades (`GET /api/auth/capabilities`),
  las solicitudes de alta, los restablecimientos de contraseña, los cambios de correo, el borrado de
  cuenta, los usuarios, las invitaciones, la salud.

Los refresh tokens rotan en cada renovación; los access tokens duran 15 minutos. Los detalles, los
límites de intentos y las defensas contra CSRF:
[security.md](security.md#authentication-and-tokens).

### Correo

Las confirmaciones de alta, los restablecimientos de contraseña, los cambios de correo, las
invitaciones y los avisos de seguridad pasan por un outbox en la base de datos, que envía un worker
con reintentos. En local, todo mensaje llega a Mailpit (`http://localhost:8070`). Sin
`MAIL_SMTP_URL` el correo está desactivado y las rutas que lo necesitan responden 503;
`GET /api/auth/capabilities` le dice a un cliente cuáles están disponibles. Los comandos del outbox:

```sh
pnpm --filter api mail test --to you@example.com   # encola un mensaje de prueba y espera a que salga
pnpm --filter api mail status [--to <address>]     # la cola, o los mensajes de una dirección
pnpm --filter api mail retry --id <id> | --failed  # vuelve a enviar los mensajes fallidos
```

Un reintento vuelve a empezar los intentos de un mensaje, cada uno con una nueva validez; `--id`
falla cuando ese mensaje no ha fallado o ha perdido su dirección. El último error de un mensaje
descartado (`expired`) dice por qué: `expired` (demasiado tarde), `not_applicable` (ya no aplica),
`superseded` (un cambio de correo deshecho lo dejó sin sentido); `:held` detrás indica que un worker
lo estaba enviando en ese momento y registra el resultado (puede que llegara a salir).

Los enlaces de esos mensajes son `<APP_ORIGIN>/app/<screen>#token=…` (`APP_BASE_PATH`, `/app` por
defecto).
<!-- prometeo:end api -->
<!-- prometeo:begin web -->

La app web sirve esas pantallas. En local `APP_ORIGIN` es la dirección de la landing: abre en su
lugar la ruta y el fragmento del enlace en el servidor de desarrollo de la app web
(`http://localhost:5170/app/<screen>#token=…`).
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

En un teléfono, la app móvil los abre cuando el dominio demuestra que es el de la app
([Los enlaces de la app](#los-enlaces-de-la-app)).
<!-- prometeo:end mobile -->
<!-- prometeo:begin api -->

Un servidor SMTP real, el remitente y los límites: [environment.md](environment.md#api-variables);
cómo funciona el outbox: [architecture.md](architecture.md#email).
<!-- prometeo:end api -->
<!-- prometeo:begin mobile -->

### Notificaciones push

La API envía notificaciones push a través del servicio de push de Expo, a todos los teléfonos de la
cuenta que las han permitido, mediante un outbox como el del correo. Viene un tipo: el aviso de
seguridad de una contraseña cambiada ("Your password was changed", que abre Settings). Desactivadas
por defecto: `PUSH_ENABLED=true` las activa, y `EXPO_ACCESS_TOKEN` (un access token de la cuenta de
Expo, con la seguridad de push reforzada activada en expo.dev → Settings → Access tokens) impide que
quien conozca el token de un teléfono le envíe notificaciones
([environment.md](environment.md#api-variables)). La app registra el teléfono en
`PUT /api/mobile/devices/{installationId}` cuando el usuario permite las notificaciones en Settings,
y lo elimina al cerrar sesión ([mobile-architecture.md](mobile-architecture.md#notifications)).

Para recibirlas necesitas un teléfono real con una build de desarrollo o de release, compilada con
un proyecto de EAS y sus credenciales (REQUIERE CONFIGURACIÓN; paso a paso en
[step-by-step.es.md](step-by-step.es.md#los-servicios-de-push-y-de-reporte-de-errores)): en
Android, el `google-services.json` del proyecto de Firebase como variable de EAS de tipo fichero
`GOOGLE_SERVICES_JSON` y su clave de FCM V1; en iOS, una clave de APNs. Los emuladores y los
simuladores no reciben token de push: la app no registra nada en ellos. El comando del outbox:

```sh
pnpm --filter api push status   # si push está activo, la cola, los dispositivos, los últimos fallos
```

Una notificación propia: [how-to.md](how-to.md#send-a-push-notification); cómo funciona el outbox:
[architecture.md](architecture.md#push-notifications); cuando las notificaciones no llegan:
[incident-response.md](incident-response.md#19-push-notifications-not-delivered).
<!-- prometeo:end mobile -->
<!-- prometeo:begin api -->

### Los comandos de la API del producto

`pnpm --filter api <script>`, además de `dev`, `build`, `start`, `typecheck`, `lint`, `test`,
`test:coverage` y `test:integration`: `openapi:export` (parte de `pnpm contract`), `db:migrate`,
`db:deploy`, `db:seed` (lo que ejecutan los `pnpm db:*` de la raíz), `user:create` y `mail` (arriba).
<!-- prometeo:end api -->
<!-- prometeo:begin web -->

`e2e:server` ejecuta la API compilada para la suite de navegador de la app web, sobre su propia base
de datos.
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

`push status` informa del outbox de push (arriba).
<!-- prometeo:end mobile -->
<!-- prometeo:begin web -->

## La app web

Una single-page app de React en `apps/web`, servida bajo `/app/` del origen del producto, junto a la
landing en `/` y la API en `/api`: un solo origen para el navegador, así que la cookie de refresh se
queda en el mismo origen y no interviene CORS. Sus páginas: inicio de sesión, alta y su
confirmación, recuperación de contraseña, los enlaces de invitación y de cambio de correo, inicio, la
cuenta (perfil, correo, contraseña, borrado de la cuenta) y, para los administradores, usuarios e
invitaciones. React Router las enruta bajo el basename `/app`; los enlaces que envía por correo la
API (`APP_BASE_PATH`) lo siguen.

- **Ejecútala:** `pnpm dev` (o `pnpm dev --only api,web`), y después `http://localhost:5170/app/`.
  Su servidor de desarrollo y `vite preview` reenvían `/api` a `API_PROXY_TARGET`
  (`http://127.0.0.1:3070`).
- **Datos:** un cliente tipado a partir de `openapi/api.json` (`apps/web/src/api/`); la sesión de
  `apps/web/src/auth/` guarda el access token en memoria y lo renueva con la cookie.
- **Configuración en tiempo de ejecución:** la app lee `/app/app-config.json` al arrancar
  (`APP_ENVIRONMENT`, `APP_RELEASE`, `WEB_SENTRY_DSN`, `WEB_SENTRY_SAMPLE_RATE`,
  `WEB_VITALS_SAMPLE_RATE`): en local lo escribe el servidor de desarrollo a partir de su propio
  entorno (`WEB_VITALS_SAMPLE_RATE=0 pnpm dev`, por ejemplo), en producción la imagen web a partir
  de `web.env`. Solo valores públicos ([environment.md](environment.md#web-variables)).
- **Web Vitals:** cada carga de página los envía a la API por defecto; los leen los dashboards y
  las alertas de `observability/` ([observability.md](observability.md)).
- **Build:** `pnpm --filter web build` (tipos, después Vite en `apps/web/dist/`), comprobada contra
  su presupuesto por `pnpm perf:check`; `pnpm --filter web preview` sirve la build.
- **Tests:** `pnpm --filter web test`; la suite de navegador, `E2E_SUITES=web pnpm test:e2e`.

Una página nueva, un rol, una variable: [how-to.md](how-to.md). El manejo de errores de punta a
punta: [error-handling.md](error-handling.md).
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

## La app móvil

Una app de Expo (SDK 58) para Android e iOS en `apps/mobile`: navegación basada en ficheros con
grupos de rutas protegidos, un cliente de API tipado a partir de `openapi/api.json`, una sesión
segura (el refresh token en el Keychain o el Keystore), detección de la falta de conexión, un
sistema de diseño con temas claro y oscuro, reporte de errores, analítica con consentimiento,
feature flags, notificaciones push, comprobaciones de accesibilidad y flujos end-to-end. Sus capas
y sus reglas: [mobile-architecture.md](mobile-architecture.md).

**El código nativo se genera.** `apps/mobile/android/` y `apps/mobile/ios/` los produce
`expo prebuild` a partir de `apps/mobile/app.config.ts` y nunca se hace commit de ellos ni se
editan a mano. No hay Expo Go: la app se ejecuta como **build de desarrollo**, tu propio binario
con herramientas de desarrollo.

**Variantes de build.** Un solo código, cuatro variantes (`APP_VARIANT`): `development`, `preview`,
`e2e`, `production`, cada una con su propio application id (`APP.identifier` + `.dev`, `.preview`,
`.e2e`, o nada) y su esquema de URL (`APP.scheme` + `-dev`, `-preview`, `-e2e`), para que se
instalen una junto a otra ([releases.md](releases.md#build-variants-and-profiles)).

### Ejecútala en un dispositivo

| Objetivo                                            | Comandos                                                                                                                                                            |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| La primera vez en Android                           | la API en marcha (`pnpm dev`), `apps/mobile/.env` creado, y después `adb reverse tcp:3070 tcp:3070` y `pnpm android` en una segunda terminal                        |
| La primera vez en iOS (macOS)                       | lo mismo con `pnpm ios` (el simulador llega a `localhost` directamente)                                                                                             |
| Cualquier otro día                                  | `pnpm dev` y `pnpm start`, y después abre la app instalada                                                                                                          |
| Después de un cambio nativo                         | `pnpm prebuild`, y después `pnpm android` / `pnpm ios` (no regeneran nada mientras existan `apps/mobile/android/` y `apps/mobile/ios/`)                             |
| Una build de desarrollo sin Android Studio ni Xcode | `eas build --profile development --platform android` (o `development-simulator` para el simulador de iOS) en `apps/mobile`, e instálala desde el enlace que muestra |

La app habla con la API real con las cuentas del seed. En la app en marcha: `r` en la terminal de
`pnpm start` recarga, `j` abre React Native DevTools, `m` abre el menú de desarrollo en el
dispositivo. Vuelve a ejecutar `adb reverse tcp:3070 tcp:3070` tras cada reinicio del emulador.

Para ver a mano un estado de error, pon el proxy de e2e entre la app y la API: ejecuta
`node apps/mobile/scripts/e2e-proxy.mjs` (puerto 4010, delante de la API en el 3070), pon
`EXPO_PUBLIC_API_URL=http://localhost:4010` y `adb reverse tcp:4010 tcp:4010`, y después haz fallar
lo que quieras ver: `curl -X POST localhost:4010/__e2e/sessions/revoke` termina la sesión en la
siguiente petición de la app, `curl -X POST localhost:4010/__e2e/sessions/expire` hace que la app la
renueve,
`curl -X POST localhost:4010/__e2e/faults -H 'Content-Type: application/json' -d '{"route":"GET /api/users/me","status":500}'`
hace fallar la pantalla de inicio, y `curl -X POST localhost:4010/__e2e/faults/clear` vuelve a dejar
pasar todas las peticiones ([testing.md](testing.md#end-to-end)).

### Los enlaces de la app

Los enlaces que envía por correo la API (`<APP_ORIGIN>/app/<screen>#token=…`) abren las pantallas
de la app cuando `APP.linkDomain` es ese dominio y la imagen web sirve la identidad de la app
(`APPLE_TEAM_ID`, `IOS_BUNDLE_ID`, `ANDROID_PACKAGE`, `ANDROID_SHA256_CERT_FINGERPRINTS`,
[environment.md](environment.md#web-variables)) en `/.well-known/apple-app-site-association` y
`/.well-known/assetlinks.json`. Hasta entonces un enlace se abre en el navegador, en la página que
sirve la imagen web en esa dirección. Las rutas aceptadas viven en `apps/mobile/src/lib/links.ts`;
un enlace nunca ejecuta una acción por sí solo
([mobile-architecture.md](mobile-architecture.md#deep-links)).

Una build de desarrollo no reclama ningún dominio: abre en su lugar el enlace con su esquema,
conservando la pantalla y el fragmento:
`adb shell am start -a android.intent.action.VIEW -d 'templateapp-dev://reset-password#token=…'`
(`xcrun simctl openurl booted '…'` en el simulador de iOS).

### Los tests de la app móvil

- `pnpm --filter mobile test` (Jest): tests unitarios, de componentes y de integración de la
  pantalla a la API; `pnpm --filter mobile test features/admin` ejecuta una carpeta.
- `pnpm test:e2e:mobile`: los flujos de Maestro (`apps/mobile/.maestro/flows/`) en un emulador o un
  teléfono con una build de release de la variante `e2e` instalada, contra la API real (`pnpm dev`, después de
  `pnpm db:seed --app api`), a través del proxy de e2e en `127.0.0.1:4010`, que arranca y detiene
  (`adb reverse tcp:4010 tcp:4010`; su log: `apps/mobile/.maestro/results/e2e-proxy.log`).
- `pnpm test:e2e:mobile:stack`: los flujos que necesitan correo, leído de Mailpit (alta, cambio de
  correo, recuperación de contraseña, borrado de cuenta), con la misma build y la misma
  preparación.
- `pnpm expo:doctor`: expo-doctor, todas las comprobaciones; las versiones de las dependencias
  contra el manifiesto del SDK instalado.

Los comandos para compilar la variante `e2e`:
[step-by-step.es.md](step-by-step.es.md#los-flujos-end-to-end-en-un-emulador).

### Builds, tiendas y actualizaciones OTA

EAS compila, firma, envía y actualiza la app; EAS CLI se ejecuta en `apps/mobile`, donde están
`eas.json` y la configuración de la app.

- **Versiones:** `apps/mobile/package.json` contiene la versión que ven los usuarios
  (release-please la sube con la versión del repositorio); EAS incrementa los números de build de
  las builds de producción.
- **Builds:** las de desarrollo las hacen los desarrolladores; `preview` y `production`, mediante
  el workflow **EAS build** desde un commit de `main` (producción: un tag de release).
- **Tiendas:** las builds de producción van a la pista interna de Google Play (como borrador) y a
  TestFlight; la publicación para el público se hace en Play Console y App Store Connect, con un
  despliegue escalonado o por fases.
- **Actualizaciones OTA:** el workflow **EAS update** envía JavaScript y recursos a las builds
  instaladas de la misma runtime version (huella nativa) sin pasar por las tiendas; un cambio
  nativo siempre necesita una build nueva.
- **Rollback:** el workflow **EAS rollback** vuelve a publicar una actualización anterior o vuelve
  al bundle embebido; una publicación en las tiendas se detiene en la tienda y se corrige con una
  actualización o una build nueva.
- **Versión mínima soportada:** `MOBILE_MIN_VERSION_IOS` y `MOBILE_MIN_VERSION_ANDROID` de la API
  responden 426 a las apps más antiguas, que muestran la pantalla de actualización con los enlaces
  a las tiendas (`EXPO_PUBLIC_STORE_URL_*`) ([releases.md](releases.md#minimum-supported-version)).

Comandos de EAS (`eas <command>`): `login`, `init`, `build`, `build:list`, `submit`, `update`,
`update:list`, `update:edit`, `update:republish`, `update:roll-back-to-embedded`, `channel:list`,
`channel:protect`, `credentials`, `env:create`, `env:list`, `device:create`, `fingerprint:compare`.
Todo en detalle: [releases.md](releases.md); lo que exigen las tiendas:
[store-compliance.md](store-compliance.md).

### Monitorizar una app publicada

- **Sentry** (cuando `EXPO_PUBLIC_SENTRY_DSN` tiene valor): cierres inesperados y errores con la
  release, la build, el id de la actualización y el canal; los source maps los suben las builds y
  el workflow EAS update.
- **Las tiendas:** Play Console → Android vitals (cierres inesperados, ANR); App Store Connect /
  Xcode Organizer (cierres inesperados, energía, bloqueos); valoraciones y reseñas.
- **EAS:** `eas update:insights`, `eas channel:insights` (adopción y tasa de cierres por
  actualización).
- **Settings → About** en la app muestra la versión, la build y la actualización que usa un
  usuario: pídela en los reportes de errores.
- **La API:** la alerta `ApiClientsRefusedAsOutdated` avisa cuando una versión mínima deja fuera a
  la mayoría de las instalaciones de una plataforma.

Los comandos propios de la app, `pnpm --filter mobile <script>`: `start`, `android`, `ios`,
`prebuild` (la raíz ejecuta estos cuatro como `pnpm start`, `pnpm android`, `pnpm ios`,
`pnpm prebuild`), `types:generate` (los tipos de Expo, las rutas tipadas), `api:types`, `build` (los
bundles de producción de las dos plataformas), `bundle:check`, `perf:check`, `test`, `test:e2e`,
`test:e2e:stack`, `expo:doctor`.
<!-- prometeo:end mobile -->
<!-- prometeo:begin landing -->

## La landing

El sitio público en `apps/landing` (Astro): la página de inicio, la de privacidad, la de borrado de
cuenta y una página de no encontrado, en inglés (`/`) y en español (`/es/`), sin JavaScript en el
cliente (la CSP tiene `script-src 'none'` y el presupuesto es de 0 kB). Ofrece los clientes del
producto, y solo esos: lo que el proyecto quita desaparece también del sitio
([how-to.md](how-to.md#the-clients-on-the-landing)).
<!-- prometeo:end landing -->
<!-- prometeo:begin web -->

Con la app web, sus acciones la abren en `/app/` (el "Iniciar sesión" de la cabecera, el "Empieza
en el navegador" de la página de inicio) y la página de inicio la muestra en una ventana de
navegador.
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

Con la app móvil dice además dónde descargarla (las insignias de las tiendas, el teléfono de la
página de inicio) y sirve la página que muestran sus enlaces donde la
app no los abre; la página de borrado de cuenta es la URL que pide el formulario de Seguridad de los
datos de Google Play.
<!-- prometeo:end mobile -->
<!-- prometeo:begin landing -->

`pnpm dev` la sirve en `http://localhost:4370`; `pnpm --filter landing build` (antes `astro check`)
y después `pnpm --filter landing preview` muestran las páginas compiladas en el mismo puerto.

Lo que cambia un producto (REQUIERE CONFIGURACIÓN):

- **El nombre**: `SITE_NAME` en `apps/landing/src/lib/site.ts`.
- **La dirección de privacidad y borrado**: `PRIVACY_EMAIL` en el mismo fichero; alguien tiene que
  leerla.
- **Los textos**: `apps/landing/src/i18n/en.ts` y `es.ts`, en el mismo cambio (un texto que falta
  hace fallar la build).
- **La política de privacidad**: `privacy` en los dos diccionarios: el texto legal, los
  proveedores, los plazos de conservación; después quita su aviso de plantilla.
- **La imagen y el icono**: `apps/landing/public/og.png` (1200 × 630) y `favicon.svg`.
- **Los colores y la tipografía**: `apps/landing/src/styles/global.css` (claro y oscuro); clases de
  Tailwind solo de ahí (lint).
  <!-- prometeo:end landing -->
  <!-- prometeo:begin mobile -->
- **Las páginas de las tiendas** (las insignias): `apps/landing/src/lib/stores.ts` cuando existan
  las fichas; vacío, las insignias quedan ocultas. El nombre es el mismo que `APP.name` en
  `apps/mobile/app.config.ts`.
  <!-- prometeo:end mobile -->
  <!-- prometeo:begin landing -->

Cómo cambiarla, y cómo la sirve la imagen web pública:
[how-to.md](how-to.md#change-the-landing).
<!-- prometeo:end landing -->
<!-- prometeo:begin audit -->

## Audit Hub

Un servicio autoalojado de registro de auditoría y seguridad: las aplicaciones que conectas le
envían sus eventos de seguridad, auditoría, acceso y sistema a través de un conector, y él los
sella, ejecuta reglas de detección, levanta alertas y da a administradores, auditores y
observadores sus propias páginas. Toda cuenta inicia sesión con un segundo factor (una app de
autenticación); no hay alta pública.

- **Ejecútalo:** `pnpm dev` (o `pnpm dev --only audit-api,audit-panel`): el panel en
  `http://localhost:5171`, la API en `http://127.0.0.1:3071/api`. `pnpm dev:totp` muestra el código
  del momento de las cuentas de desarrollo; `pnpm dev:demo` llena las páginas de administración con
  aplicaciones de demostración.
- **Sus comandos:** `pnpm --filter audit-api <script>`: `user:create`, `user:reset-mfa`, `mail`,
  `audit` (integridad, retención, exportaciones, el fin de una aplicación).
- **Conectores:** `pnpm connector <add|status|diff|update|migration> --target <project> [--kind api|spa|expo]`
  instala y actualiza un conector en la API, la app web o la app móvil de un proyecto;
  `pnpm connector:check`, cuando el repositorio también contiene el producto, instala cada uno en
  una copia desechable de las apps del producto y ejecuta allí sus puertas.
- **El stack parecido a producción:** [Los stacks parecidos a producción](#los-stacks-parecidos-a-producción).

Sus guías: ejecutarlo y operarlo, todas las variables, el correo, los canales de alerta, la
geolocalización de IP, el primer administrador, las páginas de administración:
[audit/operations.md](audit/operations.md). Conectar una aplicación:
[audit/connection-guide.md](audit/connection-guide.md). Su diseño de seguridad:
[audit/security.md](audit/security.md); sus runbooks:
[audit/incident-response.md](audit/incident-response.md); los documentos legales:
[audit/privacy/README.md](audit/privacy/README.md).
<!-- prometeo:end audit -->
<!-- prometeo:begin site -->

## El sitio de portafolio

Un portafolio estático para una persona o un estudio pequeño, en `apps/site`: su nombre, su trabajo
seleccionado, quién es, qué ofrece y cómo escribirle, en inglés y español. Astro lo compila a HTML y
CSS; ninguna página ejecuta JavaScript, y su Content-Security-Policy lo dice. No tiene API, ni base
de datos, ni servidor propio que cuidar.

```sh
pnpm --filter site dev        # http://localhost:4371, recargado en cada cambio
pnpm --filter site build      # comprueba los tipos y el contenido, escribe apps/site/dist
pnpm --filter site preview    # sirve la build en http://localhost:4371
pnpm --filter site test       # los specs, 100 % de cobertura
E2E_SUITES=site pnpm test:e2e # la suite de navegador sobre las páginas compiladas
```

- **Hazlo tuyo** (REQUIERE CONFIGURACIÓN): la plantilla trae una persona y cuatro proyectos de
  ejemplo. Sustituye el nombre, los textos en los dos idiomas, los proyectos y sus portadas, la
  imagen para compartir y el icono, y después pon `SAMPLE` a `false` en `apps/site/src/lib/site.ts`:
  hasta entonces, cada página pide a los buscadores que la dejen fuera. Cada fichero, y las reglas
  de textos, proyectos, imágenes y tipografías: [site.md](site.md#make-it-yours).
- **El aspecto**: los colores, las tipografías, los tamaños y los espacios son tokens al principio de
  `apps/site/src/styles/global.css`, en claro y oscuro.
- **Lo que pueden cargar las páginas**: solo este origen, ningún script, ningún estilo en línea;
  `pnpm perf:check` mantiene el presupuesto de JavaScript en 0 kB y lee cada página buscando lo que
  la política rechaza ([site.md](site.md#what-the-pages-may-load)).
- **Publicarlo**: el workflow **Deploy the site** lo publica en GitHub Pages; la imagen
  (`apps/site/Dockerfile`) lo sirve desde un servidor tuyo, comprobado después de cada despliegue
  con `pnpm smoke --url <origen> --platform site` ([site.md](site.md#publish-it)).

<!-- prometeo:end site -->

<!-- prometeo:begin api,audit -->

## Entorno y configuración

Dónde vive la configuración:

- `.env` (raíz, a partir de `.env.example`): los puertos que publica Docker Compose y los secretos
  de los stacks parecidos a producción. Nunca se hace commit de él.

<!-- prometeo:end api,audit -->
  <!-- prometeo:begin api -->

- `apps/api/.env` (a partir de `apps/api/.env.example`): los ajustes de la API del producto (base de
  datos, secretos, correo, Redis, límites, integraciones opcionales). La API los lee solo en
  `apps/api/src/env/env.ts` y se niega a arrancar con uno inválido, nombrándolo. Cada variable, su
  valor por defecto y sus reglas: [environment.md](environment.md#api-variables).
  <!-- prometeo:end api -->
  <!-- prometeo:begin web -->
- La app web no lee ningún `.env`: su servidor de desarrollo toma `API_PROXY_TARGET` y los ajustes
  en tiempo de ejecución de `/app/app-config.json` del entorno del comando (`apps/web/.env.example`
  los lista); en producción, el `web.env` de la imagen web. Solo valores públicos.
  <!-- prometeo:end web -->
  <!-- prometeo:begin mobile -->
- `apps/mobile/.env` (a partir de `apps/mobile/.env.example`): la configuración pública de la app
  (`EXPO_PUBLIC_*`), compilada dentro de la app y legible por cualquiera: nunca un secreto.
  `apps/mobile/src/config/env.schema.ts` la valida al evaluar la configuración de la app (un valor
  incorrecto hace fallar la build) y al arrancar. Para las builds, las variables de entorno de EAS
  de cada entorno ([releases.md](releases.md#environment-variables)).
- `apps/mobile/app.config.ts` → `APP`: nombre, slug, identificador, esquema de URL, id y owner del
  proyecto de EAS, dominio de los enlaces, colores (REQUIERE CONFIGURACIÓN);
  `apps/mobile/eas.json`: los perfiles de build y el envío a las tiendas. Con commit.
  <!-- prometeo:end mobile -->
  <!-- prometeo:begin landing -->
- La landing tampoco lee ningún `.env`: `PUBLIC_URL`, el origen de sus enlaces canónicos, va en el
  entorno del comando de build (`apps/landing/.env.example`); la imagen web escribe el origen real
  en cada página que sirve.
  <!-- prometeo:end landing -->
  <!-- prometeo:begin audit -->
- `apps/audit-api/.env` (a partir de su ejemplo): la API de Audit Hub, con variables propias
  (`AUDIT_SECRETS_KEY`, `AUDIT_INTEGRITY_KEY`, los webhooks de alertas, la geolocalización de IP):
  [audit/operations.md](audit/operations.md#environment-variables). El panel no lee ningún `.env`:
  su servidor de desarrollo toma sus ajustes del entorno del comando
  (`apps/audit-panel/.env.example`).
  <!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

- En un servidor: un fichero por contenedor en la carpeta del despliegue (`api.env`, `migrate.env`,
  …), copiado de los ficheros `*.env.example` de `deploy/`; en GitHub, las variables y los secretos
  de los entornos ([Ajustes del repositorio](#ajustes-del-repositorio)).

Todos los puertos de los servicios de desarrollo se cambian en el `.env` de la raíz (`DB_PORT`,
`REDIS_PORT`, `MAILPIT_SMTP_PORT`, `MAILPIT_UI_PORT`, `OTLP_HTTP_PORT`, `GRAFANA_PORT`,
`PROMETHEUS_PORT`): cambia uno, y la URL correspondiente en los `.env` de las APIs (`pnpm dev`
señala si no coinciden). La lista completa: [Apéndice](#apéndice-puertos-cuentas-y-documentos).

### Infraestructura opcional

Cada API funciona sin esto y sigue funcionando cuando alguna pieza cae
([architecture.md](architecture.md#optional-infrastructure)):

- **Redis**: límites de intentos, caché, locks e idempotencia compartidos entre instancias. Se
  activa con `REDIS_URL`, `RATE_LIMIT_STORE=redis` y `CACHE_STORE=redis` (`REDIS_REQUIRED=true`
  hace que la readiness dependa de él); sin él, almacenes en el proceso para una sola instancia.
- **Sentry**: `SENTRY_DSN` para una API, y un DSN propio para cada app; sin ellos, los errores van
  solo a los logs ([step-by-step.es.md](step-by-step.es.md#los-reportes-de-errores-sentry)).
- **OpenTelemetry**: `OTEL_EXPORTER_OTLP_ENDPOINT` exporta trazas y métricas. Un backend local
  (collector, Prometheus, Tempo, Loki y Grafana con todos los dashboards de `observability/`):
  `docker compose --profile observability up -d`, y después
  `OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4378` y Grafana en `http://localhost:3072`
  ([observability.md](observability.md#local-backend)).

<!-- prometeo:end api,audit -->

## Despliegue

<!-- prometeo:begin site -->

El sitio de portafolio se publica a mano desde la pestaña Actions (**Deploy the site**, en GitHub
Pages), o lo sirve su propia imagen desde un servidor tuyo: [site.md](site.md#publish-it).

<!-- prometeo:end site -->

<!-- prometeo:begin api,audit -->

Cada API del proyecto se despliega con sus imágenes en un servidor Linux propio, con Docker: el
destino de referencia ([deploy-vps.md](deploy-vps.md)). Cada servidor contiene Caddy para TLS, las
imágenes, PostgreSQL con una copia de seguridad cada noche (o uno gestionado) y Redis. Un workflow
que lanza una persona publica las imágenes una vez por commit, comprueba los ficheros del servidor,
migra, despliega, pasa el smoke test y vuelve atrás por sí solo; primero staging, y después el
mismo commit a producción cuando un revisor lo aprueba. En DigitalOcean, Terraform crea cada
servidor (`infra/terraform/digitalocean`, `pnpm iac:database`).

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

**El servidor del producto** (`deploy/vps`, en el servidor `/srv/app`): la API, su job de migración
y la imagen web pública, desplegados por el workflow **Deploy** (`deploy.yml`) en los entornos de
GitHub `staging` y `production`.

La imagen web pública (`deploy/web-image/`) sirve el origen del producto y reenvía `/api` a la API.
<!-- prometeo:end api -->
<!-- prometeo:begin landing -->

Sirve la landing en `/`.
<!-- prometeo:end landing -->
<!-- prometeo:begin web -->

Sirve la app web bajo `/app/`, con su configuración en tiempo de ejecución.
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

Sirve los ficheros de enlaces de la app móvil, y una página en los enlaces de la app para el
navegador que los abra.
<!-- prometeo:end mobile -->
<!-- prometeo:begin api -->

Sus ajustes están en `web.env` ([environment.md](environment.md#web-variables)).
<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

**El servidor de Audit Hub** (`deploy/audit-vps`, en el servidor `/srv/audit-hub`): su API, su job
de migración y la imagen del panel, desplegados por el workflow **Deploy Audit Hub**
(`deploy-audit.yml`) en los entornos `audit-staging` y `audit-production`. Aunque el repositorio
contenga un producto, Audit Hub funciona aparte de él: su propio servidor, su base de datos, sus
imágenes y sus revisores.
<!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

Dónde se explica cada parte:

- Preparar un servidor: [deploy-vps.md](deploy-vps.md); paso a paso, con una comprobación después
  de cada paso: [step-by-step.es.md](step-by-step.es.md#los-servidores).
- Desplegar, volver atrás: [deploy-vps.md](deploy-vps.md#operations),
  [ci-cd.md](ci-cd.md#deployment). Un rollback es un despliegue de un commit o un tag anterior, o
  `./rollback.sh` en el servidor.
- Las builds de las imágenes del stack y sus escaneos: [ci-cd.md](ci-cd.md#images).

### Los stacks parecidos a producción

Docker Compose construye las imágenes de producción a partir de sus Dockerfiles y las ejecuta con
ajustes de producción en tu máquina: no es un despliegue (sin TLS, credenciales locales, solo
loopback).

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

El producto: `docker compose --profile stack up --build` aplica las migraciones y lo sirve todo en
`http://localhost:8090` (la imagen web pública delante de la API, en `/api`), con Redis. Necesita
`JWT_ACCESS_SECRET` en el `.env` de la raíz. `pnpm smoke --url http://localhost:8090` lo comprueba.
<!-- prometeo:end api -->
<!-- prometeo:begin mobile -->

Para probar la pantalla de actualización de la app, arráncalo con
`STACK_MOBILE_MIN_VERSION_ANDROID=99.0.0` (o `_IOS`) en el `.env` de la raíz: todas las peticiones
de la app responden entonces 426.
<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

Audit Hub: `docker compose --profile audit-stack up --build` sirve la imagen de su panel, con la API
en `/api`, en `http://localhost:8091`. Necesita `AUDIT_JWT_ACCESS_SECRET`, `AUDIT_SECRETS_KEY` y
`AUDIT_INTEGRITY_KEY` en el `.env` de la raíz (cada uno con su propio `openssl rand -hex 32`).
`pnpm smoke --platform audit --url http://localhost:8091` lo comprueba.
<!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

Cada uno usa la base de datos de desarrollo. Detenlo con `Ctrl+C`, y después
`docker compose --profile <profile> down`.

## Operaciones

- **Smoke test:** `pnpm smoke --url <public URL> [--api <API URL>] [--release <commit>]` comprueba
  un despliegue o un stack local, en solo lectura, así que es seguro contra producción; los
  workflows de despliegue lo ejecutan tras cada despliegue ([testing.md](testing.md#smoke-test)).

<!-- prometeo:end api,audit -->
  <!-- prometeo:begin audit -->

`--platform audit` comprueba el de Audit Hub.
  <!-- prometeo:end audit -->
  <!-- prometeo:begin mobile -->

`--require-app-links` falla mientras falten los ficheros de enlaces de la app móvil.
  <!-- prometeo:end mobile -->
<!-- prometeo:begin api,audit -->

- **Copias de seguridad y restauraciones:** con la base de datos en el servidor, una copia cada
  noche guardada en él y copiada fuera de él; con una base de datos gestionada, las copias del
  proveedor y la recuperación a un momento dado ([deploy-vps.md](deploy-vps.md#backups),
  [disaster-recovery.md](disaster-recovery.md)). Un simulacro de restauración cada trimestre.
- **Dashboards y alertas:** los catálogos de métricas, los dashboards, los SLO y las reglas de
  alerta de `observability/`, cargados en tu backend
  ([observability.md](observability.md#dashboards-and-alerts-as-code), [alerting.md](alerting.md));
  `pnpm observability:check` los prueba en local como hace CI. Las comprobaciones de
  disponibilidad: [observability.md](observability.md#uptime-monitoring).
- **Incidentes:** los runbooks, uno por alerta, en [incident-response.md](incident-response.md).

<!-- prometeo:end api,audit -->
  <!-- prometeo:begin audit -->

- **Las operaciones de Audit Hub:** sus runbooks
  ([audit/incident-response.md](audit/incident-response.md)), los puntos de control de integridad
  guardados fuera de él, las solicitudes de privacidad y el fin de una aplicación
  ([audit/operations.md](audit/operations.md#privacy-requests-accounts-and-the-end-of-an-application)).
  <!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

- **Los servidores:** las imágenes antiguas eliminadas y un reinicio cuando haga falta, cada mes
  ([deploy-vps.md](deploy-vps.md#keep-the-server-healthy)); un ajuste o un secreto cambiado
  ([deploy-vps.md](deploy-vps.md#change-a-setting-or-a-secret)); un servidor perdido
  ([deploy-vps.md](deploy-vps.md#recover-a-lost-server)).

`pnpm iac:check` y `pnpm observability:check` comprueban el código de los servidores en local
(Docker), como hace CI.

<!-- prometeo:end api,audit -->

## Ajustes del repositorio

Una vez por repositorio, después del primer push (REQUIERE CONFIGURACIÓN). Paso a paso:
[step-by-step.es.md](step-by-step.es.md#los-ajustes-del-repositorio); detalles y razones:
[ci-cd.md](ci-cd.md#setting-up-the-repository).

- **Pull requests:** solo squash merging, el título del pull request como mensaje por defecto, las
  ramas head borradas tras el merge (Settings → General).
- **Permisos de los workflows:** solo lectura por defecto, y "Allow GitHub Actions to create and
  approve pull requests" para el pull request de release (Settings → Actions → General).
- **Rulesets:** `gh api repos/OWNER/REPO/rulesets --method POST --input .github/rulesets/main.json`
  (pull requests, **CI passed** y **Conventions**, code owners, historial lineal, sin force pushes)
  y `.github/rulesets/tags.json` (tags de release `v*` inmutables). Necesitan un repositorio público
  o GitHub Team; con GitHub Pro, en su lugar una regla de protección de rama en `main`. En el plan
  Free con un repositorio privado no existe ninguna de las dos: `main-guard.yml` informa entonces de
  un push a `main` que no sea un pull request fusionado ([ci-cd.md](ci-cd.md#required-check)).
- **Seguridad del código:** las alertas y las actualizaciones de seguridad de Dependabot, el
  escaneo de secretos con push protection, el reporte privado de vulnerabilidades (Settings → Code
  security).
- **Análisis opcional**, para un repositorio público o uno con GitHub Advanced Security:
  `gh variable set ENABLE_CODEQL --body true` (CodeQL en cada pull request y cada semana) y
  `gh variable set ENABLE_DEPENDENCY_REVIEW --body true`. Un proyecto privado sin Advanced Security
  las deja sin definir: Semgrep (`pnpm sast`) se ejecuta en CI de todos modos.
- **Token de release** (opcional): `gh secret set RELEASE_PLEASE_TOKEN`, un token de una GitHub App
  o un token fine-grained (contents, pull requests, issues), para que el pull request de release
  ejecute todos los workflows de pull request ([ci-cd.md](ci-cd.md#release-pull-requests)).
- **Imágenes:** `gh variable set IMAGE_PREFIX --body ghcr.io/<owner>/<repo>` (en minúsculas).
- **DAST pasivo de staging**, cuando exista, con una variable del repositorio que indique el origen
  de staging.
  <!-- prometeo:begin api -->
  `DAST_STAGING_URL` para el producto.
  <!-- prometeo:end api -->
  <!-- prometeo:begin audit -->
  `AUDIT_DAST_STAGING_URL` para Audit Hub.
  <!-- prometeo:end audit -->

Los entornos y lo que contiene cada uno:

- **Todos los entornos** permiten despliegues solo desde `main`; los de producción exigen además un
  revisor (marca "Prevent self-review").
  <!-- prometeo:begin api -->
- `staging` y `production`: el servidor del producto. Variables `DEPLOY_HOST`, `PUBLIC_URL`
  (`DEPLOY_USER`, `DEPLOY_PATH` cuando difieren de `deploy` y `/srv/app`); secretos
  `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS`. La variable del repositorio `DEPLOY_TARGET=vps`.
  <!-- prometeo:end api -->
  <!-- prometeo:begin mobile -->
- `preview` y `production`: los workflows de EAS. Secretos `EXPO_TOKEN` y, con Sentry,
  `SENTRY_AUTH_TOKEN`; variables del repositorio `SENTRY_ORG` y `SENTRY_PROJECT`.
  <!-- prometeo:end mobile -->
  <!-- prometeo:begin audit -->
- `audit-staging` y `audit-production`: el servidor de Audit Hub. Variables `DEPLOY_HOST`,
  `PUBLIC_URL` (`DEPLOY_USER`, `DEPLOY_PATH` cuando difieren de `deploy` y `/srv/audit-hub`);
  secretos `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS`. La variable del repositorio
  `AUDIT_DEPLOY_TARGET=vps` (`DEPLOY_TARGET` cuando no está definida).
  <!-- prometeo:end audit -->
  <!-- prometeo:begin site -->
- `github-pages`: la publicación del sitio de portafolio, que GitHub crea cuando Pages se pone en
  **GitHub Actions** (Settings → Pages); añade un revisor obligatorio si publicar lo necesita.
  <!-- prometeo:end site -->

Cada secreto y cada variable, dónde vive y qué lo lee:
[ci-cd.md](ci-cd.md#secrets-and-variables).

## CI/CD

- **CI** (cada pull request y cada push a `main`): un job de planificación (`scripts/ci/plan.mjs`)
  encuentra las apps presentes y las que afecta un cambio, y después ejecuta sus puertas: formato,
  lint, tipos, workflows, Semgrep, infraestructura y observabilidad como código, tests unitarios
  con cobertura, seguridad, build y presupuestos, la suite de integración de cada API, las suites
  de navegador, las imágenes construidas y escaneadas y `pnpm docs:check`. Check obligatorio:
  **CI passed**.
  <!-- prometeo:begin audit -->
  Con Audit Hub, también la comprobación de los conectores contra las apps del producto, cuando el
  repositorio las contiene.
  <!-- prometeo:end audit -->
- **Conventions** (cada pull request, de nuevo cuando se edita su título): el nombre de la rama y
  el título. Check obligatorio: **Conventions**.
- **Release** (push a `main`): release-please mantiene un pull request de release; al fusionarlo
  crea el tag `v<version>` y publica la release de GitHub con un SBOM. Una sola versión para todo
  el repositorio.
- **Dependabot auto-merge** y **Main guard**: las actualizaciones patch y minor aprobadas se
  fusionan cuando CI pasa; un push a `main` que no sea un pull request fusionado abre una issue.
- **CodeQL** (opcional), **Cerberus** (un barrido de seguridad consultivo, `CERBERUS_SSH_KEY`),
  **DAST** (cada semana, OWASP ZAP sobre las imágenes de producción, o un escaneo pasivo de
  staging).
  <!-- prometeo:begin api -->
- **Deploy** (a mano, desde `main`): el servidor del producto ([Despliegue](#despliegue)).
  <!-- prometeo:end api -->
  <!-- prometeo:begin audit -->
- **Deploy Audit Hub** (a mano, desde `main`): el servidor de Audit Hub.
  <!-- prometeo:end audit -->
  <!-- prometeo:begin mobile -->
- **E2E (Android)** (pull requests y pushes que tocan la app o la API): una build de release de la
  variante `e2e` en un emulador, los flujos de Maestro contra la API real.
- **EAS build**, **EAS update**, **EAS rollback** (a mano, desde `main`): las puertas, y después una
  build de `preview` o `production` (opcionalmente enviada a las tiendas), una actualización OTA
  (opcionalmente escalonada) o un rollback.
  <!-- prometeo:end mobile -->
  <!-- prometeo:begin site -->
- **Deploy the site** (a mano): el sitio compilado para su dirección de Pages y publicado
  ([El sitio de portafolio](#el-sitio-de-portafolio)).
  <!-- prometeo:end site -->

Ningún pull request puede publicar, desplegar, firmar ni sacar una release:
[ci-cd.md](ci-cd.md#what-protects-production). Cada workflow, su disparador y sus secretos:
[ci-cd.md](ci-cd.md#workflows).

## Mantener el proyecto al día

- **Dependabot** (`.github/dependabot.yml`, en la raíz): npm (incluido el catálogo), las actions de
  los workflows, las imágenes de Docker y Terraform, cada semana. Aprueba sus pull requests: las
  actualizaciones patch y minor se fusionan solas cuando CI está en verde; las major y las de los
  workflows las fusionas tú a mano ([ci-cd.md](ci-cd.md#dependency-updates)).
- **El catálogo:** una versión que comparten varios paquetes se cambia una sola vez, en
  `pnpm-workspace.yaml` (`catalog:`), y llega a todos los paquetes; `pnpm deps:check` comprueba la
  política.
  <!-- prometeo:begin mobile -->
- **Actualizaciones del SDK de Expo** (unas tres al año): un SDK cada vez, con
  `expo install --fix`, una build nueva y el test de actualización
  ([releases.md](releases.md#expo-sdk-upgrades)). Los plazos de las tiendas van detrás: el target
  API level de Google Play cada agosto, el Xcode/SDK mínimo de Apple cada primavera.
  <!-- prometeo:end mobile -->
- **Lo que Dependabot nunca propone:** una major LTS de Node.js (cada octubre), las major de pnpm,
  TypeScript, PostgreSQL y Redis, las versiones fijadas de las herramientas
  ([ci-cd.md](ci-cd.md#keeping-the-stack-current)).
  <!-- prometeo:begin api,audit -->
- **Una major de PostgreSQL** es un volcado y una restauración
  ([ci-cd.md](ci-cd.md#postgresql-and-redis)).
  <!-- prometeo:end api,audit -->
- **El propio Prometeo:** un proyecto creado a partir de él no lo sigue automáticamente; compara los
  cambios de una release y trae lo que necesites.

El calendario de mantenimiento:

| Cuándo         | Qué                                                                                                                                                                                                                                                           |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cada semana    | Los pull requests de Dependabot; los resultados del DAST (los lunes)                                                                                                                                                                                          |
| Cada trimestre | Las excepciones de auditoría (`audit.ignore`) y los `overrides` de seguridad de `pnpm-workspace.yaml` (quita un override cuando `pnpm why <package>` muestre una versión corregida sin él); las versiones fijadas de las herramientas; los tokens que caducan |

<!-- prometeo:begin api,audit -->

Cada servidor del proyecto, además:

| Cuándo         | Qué                                                                                                                                                                                                                                                                               |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cada mes       | Elimina las imágenes antiguas, conservando la release en marcha y el destino del rollback; reinicia cuando exista `/var/run/reboot-required` ([deploy-vps.md](deploy-vps.md#keep-the-server-healthy))                                                                             |
| Cada trimestre | Un simulacro de restauración ([disaster-recovery.md](disaster-recovery.md#restore-testing)), una alerta de prueba a través del enrutado ([alerting.md](alerting.md#escalation-requiere-configuración)), la comprobación de la copia de las copias de seguridad fuera del servidor |

<!-- prometeo:end api,audit -->
<!-- prometeo:begin mobile -->

Con la app móvil, además: en cada release, una build de preview probada en dispositivos antes de
producción; cada año, la membresía de Apple Developer y el certificado de distribución renovados
(`eas credentials -p ios`) antes de que caduquen, o la build de iOS del workflow de producción
falla.
<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

Con Audit Hub, además: cada mes, los nuevos ficheros de geolocalización de IP en cada servidor;
según se decida, el último digest de los puntos de control de integridad copiado fuera de Audit Hub
([audit/operations.md](audit/operations.md)).
<!-- prometeo:end audit -->

## Referencia de comandos

Scripts de la raíz, `pnpm <script>`. Un proyecto tiene solo los de sus apps.

### Desarrollo

- `pnpm install`: las dependencias, los hooks de Git, el código generado de cada paquete.
- `pnpm dev [--only <app>[,<app>]] [--no-services]`: los servicios que necesitan las APIs, después
  los servidores de desarrollo, y un recuadro con sus direcciones.
- `pnpm generate`: el código generado de cada paquete (el cliente de Prisma de una API, los tipos de
  Astro).
  <!-- prometeo:begin api,audit -->
- `pnpm services:up`: los servicios que necesitan las APIs (PostgreSQL, Mailpit, Redis), en Docker,
  esperando a que estén sanos.
- `pnpm db:up` / `pnpm db:down`: PostgreSQL solo / detiene todos los servicios (los datos se
  quedan).
  <!-- prometeo:end api,audit -->
  <!-- prometeo:begin mobile -->
- `pnpm start`: Metro para una build de desarrollo instalada. `pnpm android` / `pnpm ios`:
  compilan, instalan y ejecutan una build de desarrollo. `pnpm prebuild`: regenera
  `apps/mobile/android/` y `apps/mobile/ios/`.
  <!-- prometeo:end mobile -->
  <!-- prometeo:begin audit -->
- `pnpm dev:demo`: las aplicaciones de demostración de Audit Hub y su actividad. `pnpm dev:totp`: el
  código del momento de las cuentas de desarrollo.
  <!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

### Bases de datos y contratos

- `pnpm db:migrate [--app <api>] [--name <name>]`: crea una migración a partir de los cambios del
  esquema, aplica las pendientes y regenera el cliente.
- `pnpm db:deploy [--app <api>]`: aplica solo las migraciones con commit.
- `pnpm db:seed [--app <api>]`: las cuentas de desarrollo (solo bases de datos locales).
- `pnpm contract`: los contratos, y después los tipos de los clientes.

<!-- prometeo:end api,audit -->

### Calidad

- `pnpm lint` / `pnpm lint:fix`, `pnpm typecheck`, `pnpm format` / `pnpm format:check`.
- `pnpm build`: la build de producción de cada app.
- `pnpm perf:check`: el presupuesto de cada app, después de `pnpm build`.
- `pnpm docs:check`: todos los enlaces relativos y los anchors de los ficheros Markdown.
- `pnpm verify`: la puerta local: formato, lint, tipos, cobertura, build, presupuestos, seguridad.
  <!-- prometeo:begin mobile -->
- `pnpm expo:doctor`: expo-doctor, todas las comprobaciones (también lo ejecuta `pnpm verify`).
  <!-- prometeo:end mobile -->

### Tests

- `pnpm test` / `pnpm test:coverage`: los tests unitarios y de componentes.
  <!-- prometeo:begin api,audit -->
- `pnpm test:integration`: cada API contra PostgreSQL, Redis y Mailpit.
  <!-- prometeo:end api,audit -->
- `pnpm test:e2e`: las suites de navegador; `E2E_SUITES` elige algunas.
- `pnpm test:scripts`: los tests de los scripts del repositorio.
  <!-- prometeo:begin mobile -->
- `pnpm test:e2e:mobile` / `pnpm test:e2e:mobile:stack`: los flujos de Maestro, sin correo y con
  correo.
  <!-- prometeo:end mobile -->

### Seguridad y cadena de suministro

- `pnpm security`: `pnpm audit` (high), la política de dependencias y licencias, el escaneo de
  secretos.
- `pnpm deps:check` / `pnpm secrets:scan`: la política y el escaneo por separado.
- `pnpm sast`: Semgrep (Docker). `pnpm lint:workflows`: actionlint, zizmor, shellcheck (Docker).
- `pnpm sbom:generate`: un SBOM CycloneDX de las dependencias de producción.

### Entrega y operaciones

- `pnpm smoke`: el smoke test de solo lectura (`--url`, `--api`, `--release`, `--platform`,
  `--require-app-links`).
  <!-- prometeo:begin api,audit -->
- `pnpm iac:check`: Terraform (fmt, validate, tests), TFLint, Trivy, cloud-init, los roles de la
  base de datos (Docker). `pnpm iac:database`: los roles de la base de datos gestionada, a partir
  del servidor que creó Terraform.
- `pnpm observability:check`: los dashboards y las reglas de alerta contra los catálogos de
  métricas y los runbooks, y después promtool (Docker).
  <!-- prometeo:end api,audit -->
  <!-- prometeo:begin audit -->
- `pnpm connector <command> --target <project>` y `pnpm connector:check`: los conectores de Audit
  Hub.
  <!-- prometeo:end audit -->
- `pnpm prometeo <profiles|status|init|remove|check>`: el perfil y los targets del proyecto.

Los scripts propios de cada app están en su sección, más arriba; `turbo run <task> --filter <package>`
ejecuta una tarea de un paquete con sus dependencias.

## Cuando algo falla

Cada mensaje que muestran las herramientas, con su solución: [troubleshooting.md](troubleshooting.md);
lo específico de end-to-end: [testing.md](testing.md#end-to-end).
<!-- prometeo:begin api,audit -->

Cuando producción se comporta mal: [incident-response.md](incident-response.md).

<!-- prometeo:end api,audit -->

Los más comunes:

- `ERR_PNPM_NO_MATURE_MATCHING_VERSION`: una versión publicada hace menos de siete días; usa la
  anterior o espera.
- `ERR_PNPM_UNSUPPORTED_ENGINE`: Node.js anterior a 24.15.
  <!-- prometeo:begin api,audit -->
- `pnpm services:up`: "port is already allocated": otro proyecto lo ocupa; otro puerto en el `.env`
  de la raíz, y la URL de los `.env` de las APIs a juego.
- Una API se detiene al arrancar nombrando una variable: corrígela en su `.env`
  ([environment.md](environment.md)).
- `Cannot reach PostgreSQL` en `pnpm test:integration`: `pnpm services:up` (o `DATABASE_URL`
  apuntando a un servidor).
  <!-- prometeo:end api,audit -->
- `prometeo: the project still refers to what was dropped`: las líneas que lista nombran una app
  eliminada o, en un documento, un archivo de un target eliminado; márcalas para su target o elimínalas, y después `pnpm prometeo check`.
  <!-- prometeo:begin mobile -->
- "You seem to be offline" en el emulador de Android: `pnpm dev` en marcha, y
  `adb reverse tcp:3070 tcp:3070` (`tcp:4010 tcp:4010` para la build `e2e`).
- `Invalid app configuration: EXPO_PUBLIC_API_URL…`: dale valor (`apps/mobile/.env` en local, el
  entorno de EAS para las builds); HTTPS fuera de localhost.
- `pnpm expo:doctor` informa de versiones:
  `EXPO_OFFLINE=1 pnpm --filter mobile exec expo install --fix`.
- Build de Android: "A restricted method in java.lang.System has been called": JDK 17.
- Build de Android en Windows: `CMAKE_OBJECT_PATH_MAX` o "build.ninja still dirty": una ruta corta
  y un `node_modules` hoisted, o WSL 2 o EAS.
- Sin proyecto de EAS: `eas init`, y después `APP.easProjectId` y `APP.owner` en
  `apps/mobile/app.config.ts`.
- La app recibe 426 "no longer supported": el `MOBILE_MIN_VERSION_*` de la API está por encima de
  la versión de la app; quítalo en local.
  <!-- prometeo:end mobile -->
  <!-- prometeo:begin audit -->
- Audit Hub rechaza un código de inicio de sesión: el reloj de la app de autenticación va
  desajustado, o la clave no es la del seed; `pnpm dev:totp` muestra el código del momento.
  <!-- prometeo:end audit -->

## Apéndice: puertos, cuentas y documentos

### Puertos locales

<!-- prometeo:begin api,audit -->

Los de los servicios se cambian en el `.env` de la raíz:

- PostgreSQL 5470; Redis 6470; Mailpit SMTP 1070 e interfaz web 8070.
- El backend de OpenTelemetry: OTLP 4378, Grafana 3072, Prometheus 9170.

<!-- prometeo:end api,audit -->

Los de las apps:

  <!-- prometeo:begin api -->

- La API del producto 3070; el stack parecido a producción 8090.
  <!-- prometeo:end api -->
  <!-- prometeo:begin web -->
- El servidor de desarrollo de la app web 5170; en end-to-end, su preview 4173 y la API compilada 3100.
  <!-- prometeo:end web -->
  <!-- prometeo:begin landing -->
- El servidor de desarrollo y de preview de la landing 4370.
  <!-- prometeo:end landing -->
  <!-- prometeo:begin mobile -->
- Metro 8081; el proxy de e2e 4010; la imagen web de la suite de navegador 8092.
  <!-- prometeo:end mobile -->
  <!-- prometeo:begin audit -->
- La API de Audit Hub 3071 y el panel 5171; su stack 8091; en end-to-end, la API 3300 y el panel 4273.
  <!-- prometeo:end audit -->
  <!-- prometeo:begin site -->
- El servidor de desarrollo y de vista previa del sitio de portafolio 4371.
  <!-- prometeo:end site -->

<!-- prometeo:begin api,audit -->

### Cuentas de desarrollo

Solo bases de datos locales; los seeds se niegan con cualquier otra.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

La API del producto: `admin@example.com` / `admin-password` y `member@example.com` /
`member-password`.
<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

Audit Hub: `admin@example.com` / `admin-password`, `auditor@example.com` / `auditor-password`,
`viewer@example.com` / `viewer-password`, `member@example.com` / `member-password`, con el segundo
factor `JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP`.
<!-- prometeo:end audit -->

### Los demás documentos

- [step-by-step.es.md](step-by-step.es.md): qué hacer, en orden, desde cero hasta producción.
- [monorepo.md](monorepo.md): la estructura, los targets y los perfiles, las reglas.
- [engineering-standards.md](engineering-standards.md),
  [definition-of-done.md](definition-of-done.md), [CONTRIBUTING.md](../CONTRIBUTING.md): las
  reglas; cuándo está terminado un cambio; el flujo de trabajo.
- [how-to.md](how-to.md): recetas para los cambios habituales.
  <!-- prometeo:begin template -->
- [template/bootstrap.md](template/bootstrap.md): empezar un proyecto desde la plantilla y sus
  marcadores de posición.
  <!-- prometeo:end template -->
- [testing.md](testing.md), [troubleshooting.md](troubleshooting.md): los tests; cada mensaje de
  error.
- [SECURITY.md](../SECURITY.md), [ci-cd.md](ci-cd.md): el modelo de amenazas y la cadena de
  suministro; los workflows y los ajustes.
- [adr/](adr/README.md): las decisiones y sus razones.
  <!-- prometeo:begin api,audit -->
- [error-handling.md](error-handling.md), [environment.md](environment.md),
  [observability.md](observability.md), [security.md](security.md): los errores de punta a punta;
  las variables; logs, trazas, métricas; el diseño de seguridad.
- [deploy-vps.md](deploy-vps.md), [disaster-recovery.md](disaster-recovery.md),
  [load-testing.md](load-testing.md): los servidores; las copias de seguridad y las
  restauraciones; las pruebas de carga.
- [alerting.md](alerting.md), [incident-response.md](incident-response.md),
  [production-readiness.md](production-readiness.md): los SLO y las alertas; los runbooks; la lista
  de comprobación de una release.
  <!-- prometeo:end api,audit -->
- [branching.md](branching.md), [commits.md](commits.md), [code-review.md](code-review.md),
  [git-hooks.md](git-hooks.md), [definition-of-ready.md](definition-of-ready.md): las ramas, los
  títulos de los commits, la revisión, los hooks, cuándo puede empezar una historia.
- [AGENTS.md](../AGENTS.md): instrucciones para los agentes de programación con IA.
  <!-- prometeo:begin api -->
- [architecture.md](architecture.md), [api-conventions.md](api-conventions.md),
  [authorization.md](authorization.md), [database.md](database.md): la API del producto.
  <!-- prometeo:end api -->
  <!-- prometeo:begin mobile -->
- [mobile-architecture.md](mobile-architecture.md), [releases.md](releases.md),
  [store-compliance.md](store-compliance.md), [performance.md](performance.md),
  [accessibility.md](accessibility.md), [localization.md](localization.md): la app móvil.
  <!-- prometeo:end mobile -->
  <!-- prometeo:begin audit -->
- [audit/operations.md](audit/operations.md),
  [audit/connection-guide.md](audit/connection-guide.md), [audit/security.md](audit/security.md),
  [audit/incident-response.md](audit/incident-response.md), [audit/adr/](audit/adr/): Audit Hub.
  <!-- prometeo:end audit -->
  <!-- prometeo:begin site -->
- [site.md](site.md): el sitio de portafolio.
  <!-- prometeo:end site -->
