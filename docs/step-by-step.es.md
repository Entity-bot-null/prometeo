# Paso a paso: de cero a producción

English version: [step-by-step.md](step-by-step.md). Las dos versiones tienen los mismos pasos; un
cambio en una se hace también en la otra, en el mismo pull request.

Este es el **instructivo**: qué hacer, en orden, desde las decisiones y las cuentas que necesitas
antes de empezar hasta este proyecto funcionando en producción, y después el ciclo diario. Cada
paso dice qué hacer, el comando exacto, qué deberías ver si ha funcionado y qué hacer si no. El
[manual](manual.es.md) explica cómo funcionan las cosas; esta página te dice qué hacer a
continuación. Sigue el perfil de este proyecto (`pnpm prometeo status` lo muestra). Al final:

  <!-- prometeo:begin api,audit -->

- cada cambio llega a producción por el mismo camino: un pull request, CI, revisión, una release,
  staging y después producción;
  <!-- prometeo:end api,audit -->
  <!-- prometeo:begin site -->
- cada cambio llega al sitio publicado por el mismo camino: un pull request, CI, revisión, una
  release y después un despliegue que alguien inicia;
- el portafolio está publicado en GitHub Pages, o lo sirve su propia imagen en tu servidor;
  <!-- prometeo:end site -->
  <!-- prometeo:begin api -->
- la API y el sitio público del producto funcionan en su propio servidor, uno para staging y otro
  para producción;
  <!-- prometeo:end api -->
  <!-- prometeo:begin mobile -->
- la app móvil está en Google Play y en la App Store, y se actualiza over the air;
  <!-- prometeo:end mobile -->
  <!-- prometeo:begin audit -->
- Audit Hub funciona en su propio servidor, uno para staging y otro para producción, con una
  aplicación conectada;
  <!-- prometeo:end audit -->
- alguien lo vigila todo y recibe las alertas.

Cómo usarla:

- Sigue las fases en orden y haz cada **Comprobación**: cada una demuestra que los pasos anteriores
  funcionaron, así que un problema aparece donde empieza.
- Los comandos se ejecutan en una terminal, en la raíz del proyecto. En Windows usa **Git Bash**.
- Lo que va entre `<ángulos>` es un valor que sustituyes; apunta los tuyos en la
  [hoja de trabajo](#la-hoja-de-trabajo). `OWNER/REPO` es tu repositorio de GitHub.
- **REQUIERE CONFIGURACIÓN** marca lo que solo tu proyecto puede decidir;
  `git grep -n "REQUIERE CONFIGURACIÓN"` muestra lo que sigue pendiente.
  <!-- prometeo:begin mobile -->
- Algunas cuentas tardan días en aprobarse (Apple, Google): solicítalas primero y trabaja en las
  demás fases mientras esperas.
  <!-- prometeo:end mobile -->

## La línea de tiempo

- [Decisiones y cuentas](#decisiones-y-cuentas): la hoja de trabajo rellena, las cuentas
  solicitadas. 1–2 h, más la aprobación de las cuentas.
- [Tu equipo](#tu-equipo): todas las herramientas instaladas y comprobadas. De 30 min a 2 h.
- [Crea el proyecto](#crea-el-proyecto): tu repositorio, con la forma de su perfil y con tus
  nombres. 20 min.
- [Ejecútalo en local](#ejecútalo-en-local): todas las apps funcionando en tu máquina. 30–60 min.
- [Comprueba que pasan todas las puertas](#comprueba-que-pasan-todas-las-puertas): las mismas
  comprobaciones que CI, en verde en local. 30–60 min.
- [Súbelo a GitHub](#súbelo-a-github): el repositorio protegido, CI en verde en un pull request.
  1 h.
- [Haz tuya cada app](#haz-tuya-cada-app): tus funcionalidades, tu marca y tus textos. De días a
  semanas.
  <!-- prometeo:begin api,audit -->
- [Los servidores](#los-servidores): los servidores de staging y de producción listos. 2–3 h por
  servidor y entorno.
- [El primer despliegue](#el-primer-despliegue): staging en marcha, el primer administrador, un
  rollback ensayado. 1–2 h.
- [La primera release](#la-primera-release): una versión con su tag y funcionando en producción.
  1 h.
  <!-- prometeo:end api,audit -->
  <!-- prometeo:begin site -->
- [La primera release](#la-primera-release): una versión con su tag. 15 min.
- [Publica el sitio](#publica-el-sitio): el portafolio en su dirección, vigilado. 30–60 min.
  <!-- prometeo:end site -->
  <!-- prometeo:begin mobile -->
- [La app móvil: EAS y servicios](#la-app-móvil-eas-y-servicios): el proyecto de EAS, su
  configuración y las credenciales de firma. 1–2 h.
- [Las primeras builds en dispositivos reales](#las-primeras-builds-en-dispositivos-reales): builds
  de desarrollo y de preview en teléfonos. 1–2 h.
- [Las fichas de las tiendas](#las-fichas-de-las-tiendas): la app en Play Console y en App Store
  Connect. Medio día.
- [La primera publicación en las tiendas](#la-primera-publicación-en-las-tiendas): la versión 1 en
  pruebas internas y después pública. 1–2 días, más la revisión.
- [Actualizaciones over-the-air](#actualizaciones-over-the-air): un arreglo de JavaScript publicado
  sin pasar por las tiendas; un rollback ensayado. 1 h.
  <!-- prometeo:end mobile -->
  <!-- prometeo:begin audit -->
- [Conecta una aplicación a Audit Hub](#conecta-una-aplicación-a-audit-hub): un proyecto que envía
  eventos, su heartbeat visible. 1–2 h.
  <!-- prometeo:end audit -->
  <!-- prometeo:begin api,audit -->
- [Monitorización y alertas](#monitorización-y-alertas): los errores reportados, la disponibilidad
  vigilada, alguien que recibe las alertas. 1–2 h.
- [Antes de los usuarios reales](#antes-de-los-usuarios-reales): la checklist final firmada. Medio
  día.
  <!-- prometeo:end api,audit -->
- [El ciclo diario](#el-ciclo-diario) y [el calendario de mantenimiento](#el-calendario-de-mantenimiento):
  cómo llega cada cambio a producción y qué se repite.

---

## Decisiones y cuentas

Todavía no hay nada que instalar. La mayoría de los retrasos vienen de una cuenta o de una decisión
que nadie tenía cuando hacía falta: reúne esto primero.

### Decide

- [ ] **Los nombres**: el del proyecto (el que ve la gente) y el del repositorio (en minúsculas,
      con guiones: `acme-portal`).
- [ ] **El perfil** ([monorepo.md](monorepo.md#profiles)): qué apps conserva el proyecto. Un
      producto es `web`, `app` o `platform` (la app web, la app móvil o las dos, siempre con la API
      y la landing); `web-audit`, `app-audit` y `platform-audit` le añaden su propio Audit Hub,
      cuyos conectores auditan las apps del producto; `audit` es un Audit Hub solo, para
      aplicaciones que están en otro sitio; `site` es un sitio de portafolio solo, sin relación con
      ninguno de los dos.
      <!-- prometeo:begin api,audit -->
- [ ] **Los dominios**, uno por servidor y entorno, con acceso a su configuración de DNS. Esta guía
      usa los ejemplos de [Los servidores](#los-servidores); usa los tuyos.
- [ ] **Dónde funciona.** El destino ya preparado es un servidor Linux por entorno con Docker, con
      PostgreSQL y su copia de seguridad nocturna (o un PostgreSQL gestionado) y Redis
      ([deploy-vps.md](deploy-vps.md#1-what-you-need)). Con una plataforma de contenedores, las
      fases hasta los servidores son las mismas, y los servidores se sustituyen por los tuyos
      ([ci-cd.md](ci-cd.md#deployment)).
      <!-- prometeo:end api,audit -->
      <!-- prometeo:begin site -->
- [ ] **Dónde se publica el sitio**: GitHub Pages, ya preparado, o un servidor tuyo con la imagen
      del sitio ([site.md](site.md#publish-it)); y su **dirección**, la que Pages da al repositorio
      o un dominio tuyo, con acceso a su configuración de DNS.
- [ ] **Qué dice el sitio**: la persona o el estudio, los proyectos elegidos con sus imágenes, los
      textos en inglés y en español, la dirección de contacto ([site.md](site.md#make-it-yours)).
      <!-- prometeo:end site -->
- [ ] **Quién** aprueba los despliegues en producción (alguien distinto del autor), quién revisa el
      código (CODEOWNERS), quién recibe los reportes de seguridad y las alertas.
      <!-- prometeo:begin api,audit -->
- [ ] **Un proveedor de correo** (SMTP), con SPF, DKIM y DMARC en el dominio de envío: lo necesitan
      las invitaciones, la recuperación de contraseña y los avisos.
      <!-- prometeo:end api,audit -->
      <!-- prometeo:begin api -->
- [ ] **Cómo consigue la gente una cuenta** en el producto: registro abierto (`SIGN_UP_ENABLED`) o
      solo invitaciones de un administrador; los roles además de `member` y `admin`; el idioma y el
      diseño.
      <!-- prometeo:end api -->
      <!-- prometeo:begin mobile -->
- [ ] **El identificador de la app**: un dominio que sea tuyo en DNS inverso, en minúsculas
      (`com.acme.portal`). Es el paquete de Android y el bundle id de iOS, y **no se puede cambiar
      después de la primera publicación en las tiendas**. Su **esquema de URL** (`acmeportal`, para
      `acmeportal://settings`).
- [ ] **Qué datos recoge la app** (para los formularios de privacidad de las tiendas), si usa
      analítica y notificaciones push; el **contacto de soporte**, la **URL de la política de
      privacidad** y las respuestas de la **clasificación por edad**.
      <!-- prometeo:end mobile -->
      <!-- prometeo:begin audit -->
- [ ] **Las personas de Audit Hub**: al menos dos administradores (nadie restablece su propio
      segundo factor, y una acción de respuesta necesita la aprobación de un segundo
      administrador), los auditores y los observadores y las aplicaciones que ve cada uno. Cada
      persona configura una app de autenticación (TOTP).
- [ ] **Las aplicaciones que se conectan**, una por backend y entorno
      ([audit/connection-guide.md](audit/connection-guide.md#which-applications-to-register)), y
      la primera: una aplicación de prueba o un entorno de staging.
- [ ] **La retención**, los canales de alerta (Slack o Teams), la geolocalización de IP, dónde se
      guardan fuera de Audit Hub los digests de los checkpoints de integridad, y el papel legal
      ([audit/privacy/README.md](audit/privacy/README.md)).
      <!-- prometeo:end audit -->

### Solicita las cuentas

Empieza hoy: algunas tardan días.

- **GitHub**, una organización mejor que una cuenta personal. Un repositorio **privado** necesita
  **Team** (organización) o **Pro** (personal): de ello dependen los entornos con revisores
  obligatorios, los rulesets y la protección de ramas.
  <!-- prometeo:begin api,audit -->
- **Un proveedor de nube o de VPS**: un servidor por API y entorno (2 vCPU, 4 GB de RAM, Ubuntu
  24.04, una IPv4 pública); un PostgreSQL gestionado (16 o posterior, con copias de seguridad
  automáticas y recuperación a un momento dado) si elegiste uno; almacenamiento para una copia de
  las copias de seguridad fuera del servidor.
- **El DNS del dominio**: registros `A` hacia los servidores.
- **Un proveedor de correo** (Amazon SES, Postmark, Resend, Brevo…).
- **Sentry** (opcional, plan gratuito para empezar): los reportes de errores.
  <!-- prometeo:end api,audit -->
  <!-- prometeo:begin site -->
- **El DNS del dominio** (opcional): para un dominio tuyo, los registros que indica GitHub Pages, o
  un registro `A` hacia tu servidor.
  <!-- prometeo:end site -->
- **Un monitor de disponibilidad** (opcional, recomendado): una alerta cuando un sitio se cae.
- **Un gestor de contraseñas**: una bóveda compartida para los secretos de esta guía.
  <!-- prometeo:begin mobile -->
- **Apple Developer Program**, unos USD 99 al año: como particular tarda alrededor de un día, como
  **organización, de días a semanas**, y necesita un **número D-U-N-S**.
- **Google Play Console**, unos USD 25 una sola vez: la verificación de identidad tarda días. Las
  cuentas personales creadas después de noviembre de 2023 tienen que hacer una **prueba cerrada
  con al menos 12 testers durante 14 días** antes de publicar (comprueba la regla vigente en Play
  Console).
- **Expo** (expo.dev): plan gratuito para empezar; una **organización** si un equipo comparte el
  proyecto.
- **Firebase** (gratuito): un proyecto para las credenciales de push de Android. Un **Mac**
  (opcional): el simulador de iOS y las builds de iOS en local; EAS compila para iOS sin él.
  <!-- prometeo:end mobile -->
  <!-- prometeo:begin audit -->
- **Slack o Microsoft Teams** (opcional): un webhook entrante o un workflow de Teams para las
  alertas de Audit Hub. **Una app de autenticación** para cada persona que inicia sesión en Audit
  Hub.
  <!-- prometeo:end audit -->

### La hoja de trabajo

Cópiala en tus notas y rellénala sobre la marcha; los secretos van solo en el gestor de
contraseñas.

- El `OWNER/REPO` de GitHub, el perfil, las personas que aprueban y revisan.
  <!-- prometeo:begin api,audit -->
- Por servidor y entorno: el dominio, la IP del servidor, el host de la base de datos si es
  gestionada, la clave SSH de despliegue (gestor de contraseñas).
- El `MAIL_SMTP_URL` y el `MAIL_FROM` del proveedor de correo (gestor de contraseñas).
- Los DSN de Sentry, uno por app (gestor de contraseñas para los tokens de autenticación).
  <!-- prometeo:end api,audit -->
- `RELEASE_PLEASE_TOKEN` (opcional, gestor de contraseñas) y su fecha de caducidad.
  <!-- prometeo:begin api,audit -->
- El correo del primer administrador.
  <!-- prometeo:end api,audit -->
  <!-- prometeo:begin site -->
- La dirección del sitio (la que Pages da al repositorio, o tu dominio) y, en un servidor tuyo, su
  `SITE_ORIGIN`; la dirección de contacto que muestra el sitio.
  <!-- prometeo:end site -->
  <!-- prometeo:begin mobile -->
- El nombre de la app (tienda y pantalla de inicio), el identificador, el esquema de URL; la cuenta
  u organización de Expo; el Apple Team ID; el id del proyecto de EAS; `EXPO_TOKEN` (gestor de
  contraseñas).
- La clave de la cuenta de servicio de Google (JSON) y la clave de la API de App Store Connect (Key
  ID, Issuer ID, `.p8`), todo en el gestor de contraseñas; el id de la app en App Store Connect; la
  cuenta de prueba para los revisores; las URL de la política de privacidad y de soporte.
  <!-- prometeo:end mobile -->
  <!-- prometeo:begin audit -->
- Los administradores, auditores y observadores de Audit Hub con sus aplicaciones; las aplicaciones
  que se conectan (nombre, slug, entorno); las variables `AUDIT_HUB_*` de cada una (gestor de
  contraseñas, se muestran una sola vez); el webhook de Slack o de Teams; adónde van los digests de
  los checkpoints.
  <!-- prometeo:end audit -->

**Comprobación:** las decisiones de arriba tienen respuesta, y cada cuenta existe o al menos está
solicitada.

---

## Tu equipo

### Las herramientas básicas

| Herramienta        | Instalación                                                                                        | Comprobación             | Resultado esperado                               |
| ------------------ | -------------------------------------------------------------------------------------------------- | ------------------------ | ------------------------------------------------ |
| Git                | Windows: Git for Windows (incluye Git Bash y `openssl`); macOS: `xcode-select --install`           | `git --version`          | cualquiera actual                                |
| Node.js 24         | nvm (`nvm install 24`), fnm o el instalador oficial (24 LTS)                                       | `node --version`         | `v24.15.0` o posterior                           |
| pnpm               | `corepack enable` (Node.js 25 y posteriores vienen sin Corepack: antes, `npm install -g corepack`) | `pnpm --version`         | `12.5.1` (dentro del proyecto)                   |
| Docker             | Docker Desktop (Windows, macOS) o Docker Engine con el plugin de Compose (Linux)                   | `docker compose version` | `Docker Compose version v2…`                     |
| GitHub CLI         | cli.github.com                                                                                     | `gh --version`           | cualquiera actual                                |
| VS Code (sugerido) | code.visualstudio.com                                                                              |                          | al arrancar, ofrece las extensiones recomendadas |

**Comprobación:** cada comando muestra el valor esperado, y Docker Desktop dice que está en marcha.

**Si falla:** `node` muestra una versión anterior: `nvm use 24` (o `fnm use 24`) y una terminal
nueva. No se encuentra `pnpm`: otra vez `corepack enable`, como administrador (Windows) o con
`sudo`; sin Corepack, `npm install -g pnpm@12.5.1`.

### Inicia sesión en GitHub y configura Git

```
gh auth login
git config --global user.name "<Your Name>"
git config --global user.email "<you@acme.com>"
git config --global init.defaultBranch main
```

**Comprobación:** `gh auth status` dice `Logged in to github.com`; `git config --global --list`
muestra los tres valores.
<!-- prometeo:begin mobile -->

### Android Studio, el SDK y un emulador

1. Instala **Android Studio** (developer.android.com/studio). En el primer arranque, acepta la
   configuración estándar: instala el SDK de Android, las platform tools y un emulador.
1. **SDK Manager** (More Actions → SDK Manager): en **SDK Platforms**, la última versión de
   Android; en **SDK Tools**, _Android SDK Build-Tools_, _Android SDK Platform-Tools_, _Android
   Emulator_, _NDK (Side by side)_, _CMake_.
1. **Device Manager** (More Actions → Virtual Device Manager): **Create device** → un teléfono
   Pixel → una imagen de sistema reciente con Google APIs → Finish. Arráncalo una vez con ▶.
1. **JDK 17** (la versión que soporta React Native; el JDK propio de Android Studio es más nuevo):
   instala Temurin 17 (adoptium.net).
1. Variables de entorno (Windows: Sistema → Configuración avanzada → Variables de entorno;
   macOS/Linux: `~/.zshrc` o `~/.bashrc`): `ANDROID_HOME` (Windows
   `C:\Users\<you>\AppData\Local\Android\Sdk`, macOS `~/Library/Android/sdk`, Linux
   `~/Android/Sdk`), `JAVA_HOME` (la carpeta del JDK 17), y `$ANDROID_HOME/platform-tools` y
   `$ANDROID_HOME/emulator` en el `PATH`.
1. **Solo en Windows**, para las builds nativas de Android en tu máquina: los proyectos en una
   carpeta de ruta corta (`C:\dev`); las rutas largas activadas (en un PowerShell de administrador:
   `New-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem" -Name LongPathsEnabled -Value 1 -PropertyType DWORD -Force`);
   la variable de entorno de usuario `pnpm_config_node_linker` = `hoisted`
   ([testing.md](testing.md#end-to-end) explica por qué). WSL 2 o las builds de EAS evitan las
   tres cosas.

**Comprobación** (en una terminal nueva): `adb --version` muestra una versión; `emulator -list-avds`
muestra tu dispositivo virtual; `java -version` muestra `17`.

### Xcode (solo macOS)

1. Instala **Xcode** desde la App Store, ábrelo una vez, acepta la licencia e instala el simulador
   de iOS que ofrece.
1. `xcode-select --install`, y después `sudo xcode-select -s /Applications/Xcode.app`.
1. CocoaPods: `brew install cocoapods`.

**Comprobación:** `xcrun simctl list devices available` muestra iPhones; `pod --version` muestra
una versión.

### Maestro y EAS CLI

- Maestro, para los flujos end-to-end. macOS/Linux:
  `curl -Ls "https://get.maestro.mobile.dev" | bash`. Windows: `maestro.zip` de las releases de
  Maestro en GitHub, descomprimido en `C:\dev\maestro`, con `C:\dev\maestro\bin` en el `PATH` (usa
  el JDK 17 de arriba).
- EAS CLI: `npm install -g eas-cli`. Se ejecuta en `apps/mobile`, donde está `eas.json`.

**Comprobación:** `maestro --version` muestra una versión; `eas --version` muestra `eas-cli/…`.
<!-- prometeo:end mobile -->

---

## Crea el proyecto

### Tu repositorio a partir de la plantilla

En GitHub: el repositorio de Prometeo → **Use this template → Create a new repository**, owner
`OWNER`, nombre `REPO`, privado o público. Después (en Windows, dentro de `C:\dev`):

```
gh repo clone OWNER/REPO
cd REPO
corepack enable        # Node.js 25 o posterior: antes, npm install -g corepack
pnpm install
```

**Comprobación:** `ls apps` muestra `api`, `audit-api`, `audit-panel`, `landing`, `mobile`, `site` y `web`;
`pnpm install` termina con `Done in …`.

### Dale la forma de su perfil

```
pnpm prometeo init
```

Un menú pregunta qué tendrá el proyecto: **Mobile app**, **Web app**, **Landing page**, **Audit
Hub**, **Portfolio**. Flechas para moverte, espacio para seleccionar, Enter para confirmar. Cada
opción trae lo que necesita (la app móvil trae la API y las páginas de la landing que exigen las
tiendas; la app web, la API), y la línea bajo las opciones muestra los targets que se conservan y el
perfil. Después pregunta el nombre del proyecto (escribe `<repo>`), imprime un resumen de lo que se
elimina con el mismo comando sin el menú, y pregunta antes de cambiar nada; después ejecuta
`pnpm install` para actualizar el lockfile y formatea los archivos que cambió. Sin el menú:
`pnpm prometeo init --profile <profile> --name <repo>`, antes con `--dry-run` para listar cada ruta.

**Comprobación:** termina con
``The project is consistent. Next: `pnpm verify`, then commit the result.``;
`pnpm prometeo status` muestra tu perfil y `Check:    consistent`; `ls apps` muestra solo las apps
del perfil. Haz commit:
`git add -A && git commit -m "chore: shape the project to the <profile> profile"`.

**Si falla:** `the working tree has uncommitted changes`: primero haz commit de los cambios o
guárdalos con stash. Una lista de `refers to apps/<app>, which was dropped`: esos ficheros todavía
nombran una app eliminada; marca las líneas para su target o quítalas
([monorepo.md](monorepo.md#rules-every-change-follows)), y después `pnpm prometeo check`.

### La identidad de tu proyecto

Cambia lo que lleva el nombre de la plantilla o un valor de ejemplo:

- `README.md`: el título y el primer párrafo. El `package.json` de la raíz: `description`.
- `SECURITY.md`: el contacto de seguridad y los tiempos de respuesta.
- `.github/CODEOWNERS`: usuarios o equipos reales, sin comentar.
- `LICENSE`: la licencia de tu proyecto en lugar de la MIT de Prometeo.
  <!-- prometeo:begin api -->
- `apps/api/src/openapi/openapi.ts`: el título de la API; después, `pnpm contract`.
  <!-- prometeo:end api -->
  <!-- prometeo:begin web -->
- `apps/web/index.html`: el `<title>`, la meta description y `lang`.
  <!-- prometeo:end web -->
  <!-- prometeo:begin landing -->
- `apps/landing/src/lib/site.ts`: `SITE_NAME`, `PRIVACY_EMAIL` y `CONTACT_EMAIL` (alguien tiene
  que leerlos).
- `apps/landing/src/i18n/en.ts` y `es.ts`: los textos del producto de ejemplo (la primera pantalla
  y, con la presentación, lo que hace, cómo funciona y el cierre), los dos idiomas en el mismo
  cambio.
  <!-- prometeo:end landing -->
  <!-- prometeo:begin mobile -->
- `apps/mobile/.maestro/flows/*.yaml` y `apps/mobile/.maestro/stack/**/*.yaml`:
  `APP_ID: <identifier>.e2e` y `SCHEME: <scheme>-e2e`.
  <!-- prometeo:end mobile -->
  <!-- prometeo:begin audit -->
- Audit Hub conserva sus propios nombres (paquetes, títulos, la versión); solo cambian los
  contactos de arriba.
  <!-- prometeo:end audit -->
  <!-- prometeo:begin site -->
- El nombre, los textos y los proyectos del sitio llegan después, en
  [Tu sitio de portafolio](#tu-sitio-de-portafolio).
  <!-- prometeo:end site -->
  <!-- prometeo:begin mobile -->

La identidad de la app, en el bloque `APP` de `apps/mobile/app.config.ts`:

| Campo                   | Valor                                                             |
| ----------------------- | ----------------------------------------------------------------- |
| `name`                  | el nombre en la pantalla de inicio (el mismo que `SITE_NAME`)     |
| `slug`                  | un id corto en minúsculas (`acme-portal`)                         |
| `identifier`            | tu identificador (`com.acme.portal`)                              |
| `scheme`                | tu esquema de URL (`acmeportal`)                                  |
| `easProjectId`, `owner` | déjalos para [El proyecto de EAS](#el-proyecto-de-eas)            |
| `linkDomain`            | déjalo vacío hasta que existan los servidores                     |
| `colors`                | déjalo para [La marca de tu app móvil](#la-marca-de-tu-app-móvil) |

Después, `git grep -n "com.example.templateapp"` muestra solo documentación y fixtures de tests.
<!-- prometeo:end mobile -->

**Comprobación:** `git grep -n "REQUIERE CONFIGURACIÓN"` muestra lo que resuelven las fases
siguientes; `git status` muestra tus cambios. Haz commit de ellos.

---

## Ejecútalo en local

<!-- prometeo:begin api,audit -->

### La configuración local

```
cp .env.example .env
```

El `.env` de la raíz contiene los puertos que publica Docker Compose; los valores por defecto
sirven. Después, el fichero de cada app.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin site -->

El sitio de portafolio no necesita configuración para funcionar: ni `.env` ni servicios.

<!-- prometeo:end site -->
<!-- prometeo:begin api -->

La API del producto, con su secreto de firma:

```
cp apps/api/.env.example apps/api/.env
openssl rand -hex 32          # pégalo después de JWT_ACCESS_SECRET= en apps/api/.env
```

**Comprobación:** `grep -cE '^JWT_ACCESS_SECRET=[0-9a-f]{64}$' apps/api/.env` muestra `1`.
<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

La API de Audit Hub, con su secreto de firma de tokens:

```
cp apps/audit-api/.env.example apps/audit-api/.env
openssl rand -hex 32          # pégalo después de JWT_ACCESS_SECRET= en apps/audit-api/.env
```

**Comprobación:** `grep -cE '^JWT_ACCESS_SECRET=[0-9a-f]{64}$' apps/audit-api/.env` muestra `1`.
<!-- prometeo:end audit -->
<!-- prometeo:begin mobile -->

La app móvil, apuntando a la API local (`http://localhost:3070`):

```
cp apps/mobile/.env.example apps/mobile/.env
```

**Comprobación:** `grep EXPO_PUBLIC_API_URL apps/mobile/.env` muestra
`EXPO_PUBLIC_API_URL=http://localhost:3070`.
<!-- prometeo:end mobile -->
<!-- prometeo:begin api,audit -->

**Comprobación:** `git status` no muestra ningún fichero `.env`: están ignorados y nunca se hace
commit de ellos.

<!-- prometeo:end api,audit -->

<!-- prometeo:begin api,audit -->

### Arranca los servicios y crea las bases de datos

Con Docker en marcha:

```
pnpm services:up              # PostgreSQL, Mailpit y Redis, según los necesiten las APIs
```

**Comprobación:** termina con cada contenedor `Healthy`.

**Si falla:** `port is already allocated` (otro proyecto ocupa el puerto, o Windows lo tiene
reservado): otro puerto en el `.env` de la raíz (`DB_PORT=5471`, por ejemplo) y el mismo puerto en
el `DATABASE_URL` de cada API.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

La base de datos de la API del producto:

```
pnpm db:migrate --app api
pnpm db:seed --app api
```

**Comprobación:** las migraciones se aplican, y el seed muestra:

```
Seeded:
  admin   admin@example.com
  member  member@example.com
Their passwords: docs/manual.md#51-first-time.
```

Las contraseñas son `admin-password` y `member-password`: públicas, solo para esta máquina.
<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

La base de datos de Audit Hub:

```
pnpm db:migrate --app audit-api
pnpm db:seed --app audit-api
```

**Comprobación:** el seed muestra las cuentas de desarrollo, una por rol, y su segundo factor:

```
Seeded:
  admin   admin@example.com / admin-password
  auditor auditor@example.com / auditor-password
  viewer  viewer@example.com / viewer-password
  member  member@example.com / member-password
Second factor of every account (authenticator app, "enter a key"): JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP
```

Añade esa clave a una app de autenticación en tu teléfono ("enter a key", basada en el tiempo); sin
teléfono, `pnpm dev:totp` en otra terminal muestra el código actual.
<!-- prometeo:end audit -->

### Arranca los servidores de desarrollo

```
pnpm dev
```

Déjalo en marcha (terminal 1). Muestra un recuadro con las direcciones debajo de los logs.
<!-- prometeo:begin api -->

**Comprobación, la API del producto:** el recuadro muestra `API http://127.0.0.1:3070/api`;
`http://127.0.0.1:3070/api/health/ready` responde `"status":"ok"`;
`http://127.0.0.1:3070/api/docs` muestra la documentación de la API; Mailpit se abre en
`http://localhost:8070`.
<!-- prometeo:end api -->
<!-- prometeo:begin web -->

**Comprobación, la app web**, en `http://localhost:5170/app/`:

| Haz                                                        | Deberías ver                                                  |
| ---------------------------------------------------------- | ------------------------------------------------------------- |
| ábrela                                                     | la página de inicio de sesión                                 |
| inicia sesión con `member@example.com` / `member-password` | **Welcome, Member**, y los enlaces **Account** y **Sign out** |
| cierra la sesión e inicia sesión con `admin@example.com`   | también **Users** e **Invitations**                           |
| **Forgot your password?** con la dirección del member      | el mensaje de restablecimiento llega a Mailpit                |

El enlace de ese mensaje apunta a `APP_ORIGIN`; abre su ruta y su fragmento en
`http://localhost:5170` para usarlo.
<!-- prometeo:end web -->
<!-- prometeo:begin landing -->

**Comprobación, la landing:** `http://localhost:4370` abre la página de inicio, y
`http://localhost:4370/es/` la de español.
<!-- prometeo:end landing -->
<!-- prometeo:begin audit -->

**Comprobación, Audit Hub**, en `http://localhost:5171`:

| Haz                                                                         | Deberías ver                                                     |
| --------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| inicia sesión como `admin@example.com` / `admin-password`, y el código      | el Overview de las páginas de administración                     |
| cierra la sesión, inicia sesión como `member@example.com` y un código nuevo | "Your account does not have administrative access to this panel" |
| `http://127.0.0.1:3071/api/health/ready`                                    | una respuesta JSON con `"status":"ok"`                           |

Las páginas siguen vacías hasta que una aplicación envía eventos. Para verlas llenas, ejecuta
`pnpm dev:demo` una vez en otra terminal mientras `pnpm dev` está en marcha: tres aplicaciones de
demostración, tres semanas de su actividad, y alertas en cinco minutos.
<!-- prometeo:end audit -->
<!-- prometeo:begin site -->

**Comprobación, el sitio de portafolio:** `http://localhost:4371` abre la página de inicio con la
persona y los proyectos de ejemplo, y `http://localhost:4371/es/` la de español.

**Si falla:** el puerto está ocupado: detén lo que lo usa. Más en
[troubleshooting.md](troubleshooting.md).

<!-- prometeo:end site -->
<!-- prometeo:begin api,audit -->

**Si falla:** la API se detiene al arrancar y nombra una variable: ponla en el `.env` de esa API
([environment.md](environment.md)); el recuadro avisa de un puerto que no coincide con el `.env` de
la raíz: haz que coincidan. Más en [troubleshooting.md](troubleshooting.md).

<!-- prometeo:end api,audit -->
<!-- prometeo:begin mobile -->

### Compila y ejecuta la app móvil

Terminal 2. Arranca el emulador desde el Device Manager de Android Studio (o con
`emulator -avd <name>`), y después:

```
adb reverse tcp:3070 tcp:3070
pnpm android
```

La primera build tarda 10–20 minutos (compila el código nativo); las siguientes son mucho más
rápidas.

**Comprobación**, en el emulador:

| Haz                                                        | Deberías ver                                           |
| ---------------------------------------------------------- | ------------------------------------------------------ |
| la app se abre                                             | la pantalla **Welcome**                                |
| toca **Get started**                                       | la pantalla **Sign in**                                |
| inicia sesión con `member@example.com` / `member-password` | la pantalla de inicio: **Hello, Member**               |
| la pestaña **Settings**                                    | tu perfil, las opciones de tema, la versión y la build |
| cambia el tema a Dark                                      | toda la app se vuelve oscura                           |
| **Sign out** y confirma                                    | la pantalla Sign in                                    |

**iOS (en un Mac):** `pnpm ios` en lugar de `pnpm android` (el simulador llega a la API
directamente; sin `adb reverse`).

**Si falla:** "You seem to be offline" al iniciar sesión: `pnpm dev` en marcha, y otra vez
`adb reverse tcp:3070 tcp:3070` (después de cada reinicio del emulador). `SDK location not found`:
`ANDROID_HOME` no está definida; abre una terminal nueva. "A restricted method in java.lang.System
has been called": `JAVA_HOME` tiene que ser el JDK 17. En Windows, `CMAKE_OBJECT_PATH_MAX` o
"build.ninja still dirty": el paso de Windows de la configuración de Android Studio, y después
`rm -rf node_modules apps/mobile/node_modules apps/mobile/android` y `pnpm install`.

A partir de ahora: `pnpm dev` (terminal 1) y `pnpm start` (terminal 2), y abre la app instalada.
Después de un cambio nativo, `pnpm prebuild` y luego `pnpm android`: genera `apps/mobile/android/`
solo cuando no existe.
<!-- prometeo:end mobile -->

Detenlo con `Ctrl+C`; mañana basta con `pnpm dev`.

---

## Comprueba que pasan todas las puertas

Ejecútalas una vez ahora: si tu máquina pasa lo que ejecuta CI, un CI en rojo más adelante
significa un problema real en un cambio, no un problema de configuración.

### La puerta principal

```
pnpm verify
```

Ejecuta el formato, el lint, los tipos, los tests con cobertura, la build, los presupuestos y las
comprobaciones de seguridad (vulnerabilidades, licencias, secretos). Unos minutos.

**Comprobación:** termina sin errores; aparece el resumen de cobertura de cada paquete y las líneas
de los presupuestos dicen `ok`.
<!-- prometeo:begin mobile -->

expo-doctor termina con `checks passed`.
<!-- prometeo:end mobile -->

<!-- prometeo:begin api,audit -->

### Las suites de integración

Con los servicios en marcha:

```
pnpm test:integration
```

**Comprobación:** pasan todos los ficheros; cada API se ejecuta sobre su base de datos de test
(`<db>_test`), nunca sobre tus datos de desarrollo.

<!-- prometeo:end api,audit -->

### Las suites de navegador

```
pnpm exec playwright install chromium   # una vez por máquina
pnpm test:e2e
```

Ejecuta todas las suites de navegador del proyecto sobre las apps compiladas (`pnpm verify` las
compiló) y arranca los servidores que necesita cada una; `E2E_SUITES=<suite>` ejecuta una sola.
Detén antes `pnpm dev`: las suites usan sus propios puertos, y las suites con API necesitan los
servicios en marcha.

**Comprobación:** `passed`, ningún `failed`.
<!-- prometeo:begin mobile -->

La suite `app-links` compila la imagen web pública la primera vez: unos minutos.
<!-- prometeo:end mobile -->

### Las comprobaciones con Docker

```
pnpm sast
pnpm lint:workflows
```

**Comprobación:** Semgrep termina con `0 findings`; la comprobación de los workflows muestra
`No findings to report`. Las primeras ejecuciones descargan sus imágenes.
<!-- prometeo:begin api,audit -->

La configuración de los servidores:

```
pnpm observability:check
pnpm iac:check
```

**Comprobación:** la de observabilidad muestra una línea que empieza por `ok` y después el
`SUCCESS` de promtool en cada paso; la de infraestructura termina sin errores.

<!-- prometeo:end api,audit -->

<!-- prometeo:begin api,audit -->

### Los stacks parecidos a producción

Las imágenes de producción, compiladas y ejecutadas en tu máquina, con sus propios secretos en el
`.env` de la raíz.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

El producto: pega un `openssl rand -hex 32` nuevo después de `JWT_ACCESS_SECRET=` en el `.env` de
la raíz, y después:

```
docker compose --profile stack up --build
pnpm smoke --url http://localhost:8090       # en una segunda terminal
```

**Comprobación:** el smoke test termina con `Smoke test passed (public URL only).`, y
`http://localhost:8090` muestra el producto como lo sirve producción.
<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

Audit Hub: tres `openssl rand -hex 32` nuevos, después de `AUDIT_JWT_ACCESS_SECRET=`,
`AUDIT_SECRETS_KEY=` y `AUDIT_INTEGRITY_KEY=` en el `.env` de la raíz, y después:

```
docker compose --profile audit-stack up --build
pnpm smoke --platform audit --url http://localhost:8091    # en una segunda terminal
```

**Comprobación:** el smoke test termina con `Smoke test passed (public URL only).`, y
`http://localhost:8091` muestra la página de inicio de sesión; las cuentas de desarrollo también
inician sesión allí.
<!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

Detenlo con `Ctrl+C`, y después `docker compose --profile <profile> down`.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin mobile -->

### Los flujos end-to-end en un emulador

Opcional por ahora, recomendado. Con el emulador en marcha y `pnpm dev` en la terminal 1. La build
`e2e` habla con el proxy de e2e en `localhost:4010`, que `pnpm test:e2e:mobile` arranca delante de
la API y detiene al final; deja pasar todas las peticiones y solo hace fallar, a demanda, lo que
necesitan los flujos (un 429, un 500, una conexión cortada, una sesión terminada):

```
APP_VARIANT=e2e EXPO_PUBLIC_APP_ENV=development EXPO_PUBLIC_API_URL=http://localhost:4010 pnpm --filter mobile exec expo prebuild --platform android --clean --no-install
cd apps/mobile/android
APP_VARIANT=e2e EXPO_PUBLIC_APP_ENV=development EXPO_PUBLIC_API_URL=http://localhost:4010 ./gradlew assembleRelease -PreactNativeArchitectures=x86_64
cd ../../..
adb reverse tcp:4010 tcp:4010
adb shell settings put secure stylus_handwriting_enabled 0
adb shell settings put global hide_error_dialogs 1
adb shell 'am force-stop "$(cmd package resolve-activity --brief -c android.intent.category.HOME -a android.intent.action.MAIN | tail -n 1 | cut -d/ -f1)"'
adb install -r apps/mobile/android/app/build/outputs/apk/release/app-release.apk
pnpm db:seed --app api        # las cuentas de desarrollo, restablecidas
pnpm test:e2e:mobile
```

**Comprobación:** `7/7 Flows Passed`. CI ejecuta lo mismo en cada pull request. El log del proxy
está en `apps/mobile/.maestro/results/e2e-proxy.log`.

Después, los flujos que necesitan correo, leído desde Mailpit, con la misma build y la misma
configuración: `pnpm test:e2e:mobile:stack`.

**Comprobación:** `1/1 Flow Passed`: los recorridos de la cuenta (registro, cambio de correo,
recuperación de contraseña, borrado de la cuenta). `apps/mobile/android/` contiene ahora la
variante `e2e`: ejecuta `pnpm prebuild` antes de volver a `pnpm android`.
<!-- prometeo:end mobile -->

<!-- prometeo:begin api,audit -->

---

<!-- prometeo:end api,audit -->

## Súbelo a GitHub

### El primer push

```
git push --no-verify -u origin main
```

`--no-verify` solo esta vez, antes de que existan las reglas: a partir de ahora el hook rechaza los
push a `main`.

**Comprobación:** GitHub → **Actions** muestra **CI** ejecutándose en `main` y terminando en verde.

### Los ajustes del repositorio

GitHub → **Settings**:

1. **General → Pull Requests**: solo **squash merging**, el mensaje por defecto **Pull request
   title**, **Automatically delete head branches**.
1. **Actions → General → Workflow permissions**: **Read repository contents and packages
   permissions**, y marca **Allow GitHub Actions to create and approve pull requests** (el
   workflow **Release** abre el pull request de release con el token del workflow).
1. **Environments → New environment**, cada uno con las ramas de despliegue **Selected branches**
   → `main`, y los de producción con **Required reviewers** (marca **Prevent self-review**).
   <!-- prometeo:begin api -->
   El servidor del producto: `staging` y `production`.
   <!-- prometeo:end api -->
   <!-- prometeo:begin mobile -->
   Los workflows de EAS de la app móvil: `preview` y `production` (el mismo `production`).
   <!-- prometeo:end mobile -->
   <!-- prometeo:begin audit -->
   El servidor de Audit Hub: `audit-staging` y `audit-production`.
   <!-- prometeo:end audit -->
   <!-- prometeo:begin site -->
   El sitio: `github-pages`, que GitHub crea en [Publica el sitio](#publica-el-sitio).
   <!-- prometeo:end site -->
1. **Code security**: las alertas y las actualizaciones de seguridad de Dependabot, el secret
   scanning con push protection (si tu plan lo tiene), el reporte privado de vulnerabilidades.
1. **Rules → Rulesets** (un repositorio público o GitHub Team):

   ```
   gh api repos/OWNER/REPO/rulesets --method POST --input .github/rulesets/main.json
   gh api repos/OWNER/REPO/rulesets --method POST --input .github/rulesets/tags.json
   ```

   Con GitHub Pro, en su lugar: una regla de protección de rama en `main` (un pull request, una
   aprobación, los checks **CI passed** y **Conventions**). En el plan Free con un repositorio
   privado no existe ninguna de las dos, ni los revisores de los entornos: `main-guard.yml`
   informa entonces de un push a `main` que no sea un pull request fusionado, y
   `dependabot-auto-merge.yml` comprueba por sí mismo la aprobación y CI, pero nada sustituye a
   los revisores ([ci-cd.md](ci-cd.md#required-check)).

   El ruleset pide una aprobación de alguien distinto de la última persona que hizo push. Si
   trabajas solo, pon `required_approving_review_count` a `0` y `require_code_owner_review` y
   `require_last_push_approval` a `false` en `main.json` antes de importarlo; siguen siendo
   obligatorios los pull requests, **CI passed**, **Conventions**, el historial lineal y los
   squash merges.

1. **CodeQL y dependency review** (un repositorio público, o GitHub Advanced Security):
   `gh variable set ENABLE_CODEQL --body true` y
   `gh variable set ENABLE_DEPENDENCY_REVIEW --body true`. Un repositorio privado sin Advanced
   Security las deja sin definir; Semgrep se ejecuta en CI de todas formas.
   <!-- prometeo:begin api,audit -->
1. **Las imágenes**: `gh variable set IMAGE_PREFIX --body ghcr.io/<owner>/<repo>` (en minúsculas).

**Comprobación:** Settings → Environments muestra todos los entornos de arriba, limitados a `main`;
la regla para `main` existe; `gh variable list` muestra `IMAGE_PREFIX`.
<!-- prometeo:end api,audit -->
<!-- prometeo:begin site -->

**Comprobación:** la regla para `main` existe.
<!-- prometeo:end site -->

### El token de los pull requests de release

Opcional. Sin él, el workflow **Release** arranca **CI** y **Conventions** en el propio pull request
de release. Con un token de una GitHub App o un **fine-grained personal access token** (tu avatar →
Settings → Developer settings → Fine-grained tokens) limitado a `REPO`, con **Contents**, **Pull
requests** e **Issues** de lectura y escritura, el pull request de release ejecuta todos los
workflows de pull request, como el de una persona ([ci-cd.md](ci-cd.md#release-pull-requests)):

```
gh secret set RELEASE_PLEASE_TOKEN
```

**Comprobación:** `gh secret list` muestra `RELEASE_PLEASE_TOKEN`; su fecha de caducidad está en la
hoja de trabajo.

### Comprueba el flujo de pull requests

```
git switch -c chore/check-pipeline
printf '\nBuilt from Prometeo.\n' >> README.md
git commit -am "docs: check the pipeline"
git push -u origin HEAD
gh pr create --fill
gh pr checks --watch
```

**Comprobación:** **CI passed** y **Conventions** en verde; una segunda persona lo aprueba; fusiona
con **Squash and merge**. Un cambio `docs` o `chore` no publica nada: el workflow **Release** abre
un pull request de release en cuanto `main` tiene un `feat` o un `fix` que ninguna release incluye,
y arranca en él CI y **Conventions**. Déjalo abierto hasta
[La primera release](#la-primera-release).

---

## Haz tuya cada app

Todo cambio a partir de aquí pasa por [el ciclo diario](#el-ciclo-diario): una rama, un pull
request, CI, revisión, merge. Los primeros suelen ser estos.
<!-- prometeo:begin api -->

### Tus funcionalidades

La API del producto solo trae la identidad: tu dominio le añade tablas y módulos siguiendo las
recetas de [how-to.md](how-to.md) (una tabla, un módulo de la API, un endpoint, un rol, una
variable de entorno), y el contrato las sigue (`pnpm contract`). Cómo se crean las cuentas: inicio
de sesión, sesiones, los roles `member` y `admin`, recuperación y cambio de contraseña, cambio de
correo, invitaciones de los administradores (con correo), y un registro público opcional
confirmado por correo (`SIGN_UP_ENABLED`): ajústalo a lo que decidiste. El primer administrador, y
todas las cuentas mientras el correo está desactivado, se crean con el comando `create-user`
([Crea el primer administrador](#crea-el-primer-administrador)).

**Comprobación, en cada cambio:** `pnpm verify` y `pnpm test:integration` pasan en local, y **CI
passed** está en verde en su pull request.
<!-- prometeo:end api -->
<!-- prometeo:begin web -->

### Tu app web

`apps/web/src/index.css` contiene estilos provisionales y los textos de las páginas están en
`apps/web/src`: sustitúyelos por el diseño y el idioma del producto. Una página por funcionalidad,
con sus datos a través del cliente tipado ([how-to.md](how-to.md)). Los reportes de errores y las
Web Vitals se activan por despliegue ([Monitorización y alertas](#monitorización-y-alertas)).

**Comprobación:** la app web muestra tu diseño en `http://localhost:5170/app/`; `pnpm verify` pasa.
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

### La marca de tu app móvil

1. Sustituye las cinco imágenes de `apps/mobile/assets/images/` por las de tu diseñador, con los
   tamaños de [README.md](../README.md#branding) (el icono de iOS sin transparencia; el icono
   adaptativo de Android con el logo dentro del 66 % central; el icono de notificación blanco sobre
   transparente).
1. Los colores: `apps/mobile/src/ui/theme/tokens.ts` (la paleta, clara y oscura) y `APP.colors` en
   `apps/mobile/app.config.ts`. `pnpm test` comprueba el contraste del texto en los dos temas.
1. Los textos de las pantallas (`apps/mobile/src/features/*`), los puntos del onboarding, el nombre
   de la app.
1. Una pantalla por funcionalidad: [how-to.md](how-to.md#add-a-screen-to-the-mobile-app). Los flujos de
   Maestro esperan `Hello, Member` en la pantalla de inicio después de iniciar sesión: apúntalos a
   la tuya cuando la sustituyas.
1. Los iconos y la splash son nativos: `pnpm prebuild`, y después `pnpm android` / `pnpm ios`, para
   verlos.

**Comprobación:** el icono, la splash y los colores en el emulador son los tuyos; `pnpm test` pasa
(el contraste).

### Piezas opcionales de la app móvil

- **Enlaces desde tu dominio:** `APP.linkDomain` (el dominio del `APP_ORIGIN` de la API), las rutas
  de `apps/mobile/src/lib/links.ts`, y la identidad de la app en la imagen web (`APPLE_TEAM_ID`,
  `IOS_BUNDLE_ID`, `ANDROID_PACKAGE`, `ANDROID_SHA256_CERT_FINGERPRINTS`,
  [environment.md](environment.md#web-variables)), que entonces sirve los ficheros que reclaman
  `/app/*` ([mobile-architecture.md](mobile-architecture.md#deep-links)). Compruébalos con
  `pnpm smoke --url https://<domain> --require-app-links`.
- **Los enlaces a las tiendas de la pantalla de actualización:** en cuanto existan las páginas de
  las tiendas, `EXPO_PUBLIC_STORE_URL_IOS` y `EXPO_PUBLIC_STORE_URL_ANDROID` en cada entorno de
  EAS; los `MOBILE_MIN_VERSION_*` de la API deciden quién la ve
  ([releases.md](releases.md#minimum-supported-version)).
- **Las notificaciones push:** la app registra cada teléfono en la API por sí sola; la API las
  envía en cuanto `PUSH_ENABLED` y `EXPO_ACCESS_TOKEN` están definidas en el servidor, y los
  teléfonos necesitan las credenciales de
  [Los servicios de push y de reporte de errores](#los-servicios-de-push-y-de-reporte-de-errores).
  Una notificación propia: [how-to.md](how-to.md#send-a-push-notification).
- **La analítica:** un proveedor en `apps/mobile/src/lib/analytics/providers.ts`.

**Comprobación:** lo que hayas activado funciona contra la API en tu máquina; `pnpm verify` pasa.
<!-- prometeo:end mobile -->
<!-- prometeo:begin landing -->

### Tu landing

El nombre, la dirección de privacidad, los textos en los dos idiomas, el texto legal de la política
de privacidad, los colores, el icono y la imagen para compartir
([manual.es.md](manual.es.md#la-landing), [how-to.md](how-to.md#change-the-landing)).

**Comprobación:** `http://localhost:4370` y `/es/` muestran tu sitio; `pnpm --filter landing build`
pasa.
<!-- prometeo:end landing -->
<!-- prometeo:begin audit -->

### Prepara tu instancia de Audit Hub

1. **Los documentos legales.** [audit/privacy/](audit/privacy/README.md) contiene plantillas, no
   asesoramiento legal: el contrato de encargado del tratamiento, los párrafos que cada aplicación
   conectada añade a su aviso de privacidad, una evaluación de impacto y el procedimiento ARCO.
   Rellena cada valor de ejemplo con el papel que decidiste y entrégalos a tu asesor legal
   ([Before using them](audit/privacy/README.md#before-using-them)). Los propios usuarios de Audit
   Hub también necesitan un aviso de privacidad tuyo.
1. **Cómo se crean las cuentas.** Inicio de sesión con segundo factor para todas las cuentas, los
   roles `member` (que no puede iniciar sesión), `viewer`, `auditor` y `admin`, invitaciones de los
   administradores, recuperación y cambio de contraseña, cambio de correo. No hay registro público
   (`SIGN_UP_ENABLED=true` detiene el arranque).
1. **Cambios en Audit Hub** (opcional; la mayoría de las instancias lo ejecutan tal cual). Los
   umbrales de las reglas de detección son puntos de partida, que se ajustan con tráfico real
   ([audit/security.md](audit/security.md#detection-rules)).

**Comprobación:** los documentos están en manos del asesor legal; en cada cambio tuyo, `pnpm verify`
pasa y **CI passed** está en verde en su pull request.
<!-- prometeo:end audit -->
<!-- prometeo:begin site -->

### Tu sitio de portafolio

La persona de ejemplo, Ada Ferrer, y sus cuatro proyectos están ahí para que el diseño se vea con
contenido real. Sustitúyelo todo; cada fichero que hay que cambiar tiene un comentario
`REQUIERE CONFIGURACIÓN`, y [site.md](site.md#make-it-yours) dice qué contiene cada uno:

- `apps/site/src/lib/site.ts`: el nombre, la dirección de correo, los perfiles en otros sitios.
- `apps/site/src/i18n/en.ts` y `es.ts`: cada texto, los dos idiomas en el mismo cambio.
- `apps/site/src/content/work/en/` y `es/`: un fichero por proyecto, con el mismo nombre en los dos
  idiomas; su portada en `apps/site/src/assets/work/`, ya comprimida (WebP o AVIF, de unos 2000 px
  de ancho).
- `apps/site/public/og.png` y `favicon.svg`: la imagen al compartir y el icono de la pestaña.
- El aspecto: los tokens del principio de `apps/site/src/styles/global.css`.

Después pon `SAMPLE` a `false` en `apps/site/src/lib/site.ts`: mientras es `true`, se pide a los
buscadores que no indexen el sitio.

**Comprobación:** `pnpm --filter site dev` muestra tu nombre y tus proyectos en los dos idiomas;
`git grep -n "REQUIERE CONFIGURACIÓN" apps/site/src` no muestra nada; `pnpm verify` pasa.

<!-- prometeo:end site -->
<!-- prometeo:begin api,audit -->

Prepara pronto los servidores y el primer despliegue: así cada cambio fusionado se puede probar en
un servidor real.

<!-- prometeo:end api,audit -->

---

<!-- prometeo:begin api,audit -->

## Los servidores

Cada API del proyecto funciona con sus imágenes en un servidor Linux propio por entorno, desplegada
por su propio workflow ([deploy-vps.md](deploy-vps.md) explica cada pieza). Haz esta fase una vez
por servidor y entorno: primero staging, después producción. Los valores que cambian entre
servidores:

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

**El servidor del producto**: el dominio `app.acme.com` (producción) o `staging.acme.com`; los
ficheros en `deploy/vps`, en el servidor en `/srv/app`; la base de datos `app`; los entornos de
GitHub `staging` y `production`; el workflow `deploy.yml`.
<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

**El servidor de Audit Hub**: el dominio `audit.acme.com` (producción) o `audit-staging.acme.com`;
los ficheros en `deploy/audit-vps`, en el servidor en `/srv/audit-hub`; la base de datos `audit`;
los entornos de GitHub `audit-staging` y `audit-production`; el workflow `deploy-audit.yml`.
<!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

Más abajo, `<domain>`, `<folder>` y `<database>` son los del servidor y el entorno que estás
preparando, y `<env>` es `staging` o `production`. Los pasos desde
[Crea el servidor](#crea-el-servidor) hasta [Crea la base de datos](#crea-la-base-de-datos)
preparan a mano el servidor y la base de datos, con cualquier proveedor; en DigitalOcean, Terraform
puede hacerlo en su lugar.

### En DigitalOcean, con Terraform (opcional)

Qué crea Terraform, cuánto cuesta y por qué:
[deploy-vps.md](deploy-vps.md#provision-with-terraform-digitalocean). Necesitas Terraform 1.17
(`terraform version` muestra `Terraform v1.17.`) y un token de la API de DigitalOcean con permiso
de escritura (**API → Tokens**). En tu equipo, la clave de despliegue de este servidor, y después
su fichero de ajustes:

```
ssh-keygen -t ed25519 -N "" -C "github-deploy-<env>" -f deploy_<env>
cd infra/terraform/digitalocean
cp terraform.tfvars.example <env>.tfvars
```

Edita `<env>.tfvars`: `project_name`, `environment`, `domain`, tu clave pública SSH
(`admin_ssh_public_key`, el contenido de `~/.ssh/id_ed25519.pub`), el contenido de
`deploy_<env>.pub` (`deploy_ssh_public_key`) y `alert_emails` (miembros verificados de tu equipo
de DigitalOcean). Deja `admin_cidrs = ["0.0.0.0/0"]`: los runners de GitHub se conectan por SSH
desde direcciones que cambian. Un estado de Terraform por servidor: un proyecto con dos servidores
los mantiene separados ([deploy-vps.md](deploy-vps.md#state)).

<!-- prometeo:end api,audit -->
<!-- prometeo:begin audit -->

Para el servidor de Audit Hub, también `deploy_path = "/srv/audit-hub"` y
`database_name = "audit"`.
<!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

Después créalo (pega el token cuando `read` espere, y pulsa Enter):

```
read -rs DIGITALOCEAN_TOKEN && export DIGITALOCEAN_TOKEN
terraform init
terraform workspace new <env>
terraform plan -var-file=<env>.tfvars -out=<env>.tfplan
terraform apply <env>.tfplan
rm <env>.tfplan
ssh "$(terraform output -raw ssh_admin)" cloud-init status --wait
```

La primera conexión SSH pregunta si confiar en la clave del servidor: compara su huella con la que
muestra el servidor en la **Droplet Console** de DigitalOcean (entra como `ops` y ejecuta
`ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub`). Después apunta el dominio al servidor, salvo
que lo haya hecho `manage_dns = true`: el registro que muestra `terraform output dns_record`, en tu
proveedor de DNS. Por último, los roles de la base de datos y la clave del servidor para GitHub:

```
cd ../../..
pnpm iac:database
ssh-keyscan -t ed25519 <domain> > known_hosts_<env>
```

**Comprobación:** `cloud-init status --wait` termina con `status: done`; `pnpm iac:database`
termina con
`Done: the database <database> (owner app_migrator) and the role app_runtime.`;
`ssh -i deploy_<env> deploy@<domain> 'docker ps'` muestra una tabla vacía (solo las cabeceras);
`ssh-keygen -lf known_hosts_<env>` muestra la huella que comparaste. Sigue en
[Copia los ficheros de despliegue al servidor](#copia-los-ficheros-de-despliegue-al-servidor).

**Si falla:** `401` o `Unable to authenticate you`: `DIGITALOCEAN_TOKEN` no está exportada en esta
terminal, o el token no tiene permiso de escritura. `Invalid value for variable`: el valor que
nombra (`variables.tf` dice qué acepta cada uno). `SSH Key is already in use on your account`: una
clave de despliegue por servidor y entorno, o borra la antigua (**Settings → Security**).
`Provider produced inconsistent result after apply`: la IP reservada apareció tarde;
`terraform import -var-file=<env>.tfvars digitalocean_reserved_ip.app <address>`, y después plan y
apply otra vez. `The workspace (...) is not the environment (...)`:
`terraform workspace select <env>`. `status: error`: `/var/log/cloud-init-output.log` en el
servidor nombra el comando que falló. `pnpm iac:database`: `Permission denied (publickey)`: tu
clave SSH no es `admin_ssh_public_key`.

### Crea el servidor

En la consola de tu proveedor: un servidor con **Ubuntu 24.04 LTS**, 2 vCPU y 4 GB de RAM o más,
una IPv4 pública y tu clave pública SSH personal para el primer acceso. Si el proveedor tiene
cortafuegos, permite TCP 22, 80 y 443, y UDP 443.

**Comprobación:** `ssh root@<server IP>` (o el usuario que indique el proveedor) abre una shell en
el servidor.

### Apunta el dominio al servidor

En tu proveedor de DNS: un registro **A** `<domain>` → la IPv4 del servidor. Ningún registro
**AAAA**: el despliegue solo sirve IPv4 ([deploy-vps.md](deploy-vps.md#2-create-the-server) explica
por qué).

**Comprobación**, al cabo de unos minutos: `nslookup <domain>` responde con la dirección del
servidor.

### Instala Docker y cierra el cortafuegos

Conectado al servidor, un bloque cada vez:

```
sudo apt-get update
sudo apt-get install -y ca-certificates curl
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}") stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
```

```
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw allow 443/udp
sudo ufw --force enable
sudo apt-get install -y unattended-upgrades
sudo dpkg-reconfigure --priority=low unattended-upgrades
```

**Comprobación:** `docker compose version` muestra `Docker Compose version v2` o posterior;
`sudo ufw status` muestra OpenSSH, 80 y 443 como `ALLOW`.

### Crea el usuario de despliegue

En el servidor:

```
sudo adduser --disabled-password --gecos "" deploy
sudo usermod -aG docker deploy
sudo install -d -m 755 -o deploy -g deploy <folder>
sudo install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
```

En **tu equipo**, una clave con la que se conecta GitHub (una por servidor y entorno; sin frase de
paso):

```
ssh-keygen -t ed25519 -N "" -C "github-deploy-<env>" -f deploy_<env>
scp deploy_<env>.pub <your user>@<domain>:/tmp/deploy.pub
ssh <your user>@<domain> 'sudo install -m 600 -o deploy -g deploy /tmp/deploy.pub /home/deploy/.ssh/authorized_keys && rm /tmp/deploy.pub'
ssh-keyscan -t ed25519 <domain> > known_hosts_<env>
```

**Comprobación:** `ssh -i deploy_<env> deploy@<domain> 'docker ps'` muestra una tabla vacía (solo
las cabeceras). `ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub` en el servidor y
`ssh-keygen -lf known_hosts_<env>` en tu equipo muestran la misma huella.

### Crea la base de datos

**En el servidor** (la opción por defecto): aquí no hay nada que hacer. Los ficheros de despliegue
mantienen `COMPOSE_PROFILES=db` en `server.env`, y el primer despliegue arranca allí PostgreSQL y
crea la base de datos y sus roles, con las contraseñas generadas en el paso siguiente
([deploy-vps.md](deploy-vps.md#on-this-server)).

**Una base de datos gestionada:** en la consola de tu proveedor, un **PostgreSQL 16 o posterior**
gestionado: la región del servidor, las **copias de seguridad automáticas** y la **recuperación a
un momento dado** activadas, la **protección contra el borrado** activada, acceso solo desde la IP
del servidor (o desde una red privada). Genera dos contraseñas (`openssl rand -hex 24`, dos veces)
y guárdalas en el gestor de contraseñas. Después, conectado como el administrador del proveedor
(`psql "<admin connection string>"`):

```sql
CREATE ROLE app_migrator LOGIN PASSWORD '<migrator password>';
GRANT app_migrator TO CURRENT_USER;
CREATE DATABASE <database> OWNER app_migrator;
CREATE ROLE app_runtime LOGIN PASSWORD '<runtime password>' CONNECTION LIMIT 50;
```

Después, conectado **como `app_migrator`** a esa base de datos
(`psql "postgresql://app_migrator:<migrator password>@<host>:5432/<database>?sslmode=require"`):

```sql
GRANT CONNECT ON DATABASE <database> TO app_runtime;
GRANT USAGE ON SCHEMA public TO app_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO app_runtime;
```

**Comprobación:** cada sentencia responde `CREATE ROLE`, `GRANT ROLE`, `CREATE DATABASE`, `GRANT`
o `ALTER DEFAULT PRIVILEGES`, sin errores. Sin `GRANT app_migrator TO CURRENT_USER`, PostgreSQL 16
y posteriores rechazan `CREATE DATABASE` (`must be able to SET ROLE "app_migrator"`). El migrador
es el dueño del esquema y lo cambia; la API se conecta como `app_runtime`, que solo lee y escribe
datos.

### Copia los ficheros de despliegue al servidor

Desde la carpeta del proyecto en tu equipo, y después en el servidor como `deploy`
(`ssh -i deploy_<env> deploy@<domain>`), cada fichero a partir de su ejemplo. Con una base de datos
gestionada, sáltate `db.env` y `backup.env` y sus líneas de abajo. Los secretos se generan en el
servidor y se escriben en cada fichero que los necesita; nunca aparecen en la pantalla.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

**El servidor del producto:**

```
scp deploy/vps/* deploy@<domain>:/srv/app/
```

```
cd /srv/app
chmod 755 deploy.sh rollback.sh db-init.sh backup.sh
for f in server api migrate web redis db backup; do cp "$f.env.example" "$f.env"; done
chmod 600 *.env
migrator=$(openssl rand -hex 24) runtime=$(openssl rand -hex 24) backup=$(openssl rand -hex 24) redis=$(openssl rand -hex 24)
sed -i "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$(openssl rand -hex 24)|; s|^APP_MIGRATOR_PASSWORD=.*|APP_MIGRATOR_PASSWORD=$migrator|; s|^APP_RUNTIME_PASSWORD=.*|APP_RUNTIME_PASSWORD=$runtime|; s|^APP_BACKUP_PASSWORD=.*|APP_BACKUP_PASSWORD=$backup|" db.env
sed -i "s|^PGPASSWORD=.*|PGPASSWORD=$backup|" backup.env
sed -i "s|^REDIS_PASSWORD=.*|REDIS_PASSWORD=$redis|" redis.env
sed -i "s|<APP_RUNTIME_PASSWORD>|$runtime|; s|<REDIS_PASSWORD>|$redis|; s|^JWT_ACCESS_SECRET=.*|JWT_ACCESS_SECRET=$(openssl rand -hex 32)|" api.env
sed -i "s|<APP_MIGRATOR_PASSWORD>|$migrator|" migrate.env
unset migrator runtime backup redis
```

Después edita cada fichero (`nano <file>`, guarda con `Ctrl+O`, sal con `Ctrl+X`):

| Fichero       | Qué poner                                                                                                                                                                                       |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `server.env`  | `APP_DOMAIN=<domain>`; deja `COMPOSE_PROFILES=db` (la base de datos en el servidor), o borra esa línea (una base de datos gestionada)                                                           |
| `api.env`     | `APP_ENVIRONMENT=<env>`, `APP_ORIGIN=https://<domain>`; con una base de datos gestionada, también `DATABASE_URL=postgresql://app_runtime:<runtime password>@<db host>:5432/app?sslmode=require` |
| `migrate.env` | nada con la base de datos en el servidor; con una gestionada, `DATABASE_URL=postgresql://app_migrator:<migrator password>@<db host>:5432/app?sslmode=require`                                   |
| `web.env`     | los ajustes de la imagen web pública: más abajo                                                                                                                                                 |

**El correo** (lo necesitan el registro, la recuperación de contraseña, las invitaciones y los
cambios de correo): en `api.env`,
`MAIL_SMTP_URL=smtps://<user>:<password, percent-encoded>@<provider host>:465` y
`MAIL_FROM="Acme <no-reply@acme.com>"`, con SPF, DKIM y DMARC en el proveedor
([manual.es.md](manual.es.md#correo)).
<!-- prometeo:end api -->
<!-- prometeo:begin web -->

**La app web** (`web.env`): `APP_ENVIRONMENT=<env>`; su DSN de Sentry llega en
[Monitorización y alertas](#monitorización-y-alertas).
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

**Las notificaciones push** (opcional): en `api.env`, `PUSH_ENABLED=true` y
`EXPO_ACCESS_TOKEN=<token>`, un token de acceso de tu cuenta de Expo (expo.dev → **Settings →
Access tokens**), con la seguridad reforzada de push activada en esa página
([manual.es.md](manual.es.md#notificaciones-push)). **La identidad de la app** (`web.env`), cuando
la tengas: el Apple Team ID y el bundle identifier (cuando EAS registre la app, en
[Las credenciales de firma](#las-credenciales-de-firma)), el application id de Android y la huella
SHA-256 de la clave de firma de apps de Google (cuando Play App Signing la tenga, en
[Las fichas de las tiendas](#las-fichas-de-las-tiendas)): descomenta las cuatro líneas y
rellénalas, y después vuelve a crear el contenedor web
(`docker compose --env-file server.env --env-file release.env up -d --wait web`). Hasta entonces,
los enlaces de los correos se abren en el navegador.
<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

**El servidor de Audit Hub:**

```
scp deploy/audit-vps/* deploy@<domain>:/srv/audit-hub/
```

```
cd /srv/audit-hub
chmod 755 deploy.sh rollback.sh db-init.sh backup.sh
for f in server api migrate panel redis db backup; do cp "$f.env.example" "$f.env"; done
chmod 600 *.env
migrator=$(openssl rand -hex 24) runtime=$(openssl rand -hex 24) backup=$(openssl rand -hex 24) redis=$(openssl rand -hex 24)
sed -i "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$(openssl rand -hex 24)|; s|^APP_MIGRATOR_PASSWORD=.*|APP_MIGRATOR_PASSWORD=$migrator|; s|^APP_RUNTIME_PASSWORD=.*|APP_RUNTIME_PASSWORD=$runtime|; s|^APP_BACKUP_PASSWORD=.*|APP_BACKUP_PASSWORD=$backup|" db.env
sed -i "s|^PGPASSWORD=.*|PGPASSWORD=$backup|" backup.env
sed -i "s|^REDIS_PASSWORD=.*|REDIS_PASSWORD=$redis|" redis.env
sed -i "s|<APP_RUNTIME_PASSWORD>|$runtime|; s|<REDIS_PASSWORD>|$redis|; s|^JWT_ACCESS_SECRET=.*|JWT_ACCESS_SECRET=$(openssl rand -hex 32)|; s|^AUDIT_SECRETS_KEY=.*|AUDIT_SECRETS_KEY=$(openssl rand -hex 32)|; s|^AUDIT_INTEGRITY_KEY=.*|AUDIT_INTEGRITY_KEY=$(openssl rand -hex 32)|" api.env
sed -i "s|<APP_MIGRATOR_PASSWORD>|$migrator|" migrate.env
unset migrator runtime backup redis
```

Guarda también `AUDIT_SECRETS_KEY` y `AUDIT_INTEGRITY_KEY` en el gestor de contraseñas
(`grep -E '^AUDIT_(SECRETS|INTEGRITY)_KEY=' api.env`): perder la primera es perder los secretos que
guarda Audit Hub, y la segunda firma los sellos del registro de auditoría. Después edita cada
fichero (`nano <file>`):

| Fichero       | Qué poner                                                                                                                                                                                         |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `server.env`  | `APP_DOMAIN=<domain>`; deja `COMPOSE_PROFILES=db`, o borra esa línea (una base de datos gestionada)                                                                                               |
| `api.env`     | `APP_ENVIRONMENT=<env>`, `APP_ORIGIN=https://<domain>`; con una base de datos gestionada, también `DATABASE_URL=postgresql://app_runtime:<runtime password>@<db host>:5432/audit?sslmode=require` |
| `migrate.env` | con una base de datos gestionada, `DATABASE_URL=postgresql://app_migrator:<migrator password>@<db host>:5432/audit?sslmode=require`                                                               |
| `panel.env`   | `APP_ENVIRONMENT=<env>`                                                                                                                                                                           |

**El correo** (lo necesitan las invitaciones, la recuperación de contraseña y los correos de
alerta): `MAIL_SMTP_URL` y `MAIL_FROM` en `api.env`, como en cualquier API
([audit/operations.md](audit/operations.md#email)). **Los canales de alerta** (opcional):
`AUDIT_SLACK_WEBHOOK_URL` o `AUDIT_TEAMS_WEBHOOK_URL`
([audit/operations.md](audit/operations.md#alert-notifications)). **La geolocalización de IP**
(opcional): los ficheros y las variables `GEOIP_*` de
[audit/operations.md](audit/operations.md#ip-geolocation).
<!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

Con Terraform, los dos valores de `DATABASE_URL` ya están completos: en
`infra/terraform/digitalocean`, `terraform output -raw database_runtime_url` (`api.env`) y
`terraform output -raw database_migrator_url` (`migrate.env`). Con una base de datos gestionada en
DigitalOcean o en Amazon RDS, termina las dos URL con `?sslmode=require&uselibpqcompat=true` en su
lugar (las salidas de Terraform ya lo hacen), o la API rechaza el certificado del proveedor
([deploy-vps.md](deploy-vps.md#6-the-files-on-the-server)). Si una prueba de correo después del
primer despliegue termina en un timeout, puede que el servidor no tenga permitido enviar SMTP
(DigitalOcean bloquea los puertos 25, 465 y 587 en muchas cuentas): usa el puerto 2525 del
proveedor o pregunta a su soporte.

Más adelante, cuando una release cambie uno de estos ficheros (Dependabot actualiza las imágenes de
Caddy, PostgreSQL y Redis), el despliegue se detiene en **Check the server's deploy files** hasta
que vuelvas a copiarlos ([deploy-vps.md](deploy-vps.md#update-the-server-files)).

**Comprobación:** `ls -l <folder>` muestra cada fichero `.env` como `-rw-------`, y
`grep -nE '^[^#].*(<|example\.com)|^[A-Z_]+=$' *.env` no muestra nada (no queda ningún valor de
ejemplo, ningún dominio de ejemplo ni ningún valor vacío).

### Dale a GitHub los datos del servidor

Para el entorno que estás preparando. Guarda `deploy_<env>` en el gestor de contraseñas, y después
bórralo de tu equipo junto con `known_hosts_<env>`.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

**El servidor del producto** (`<env>` es `staging` o `production`):

```
gh variable set DEPLOY_TARGET --body vps
gh variable set DEPLOY_HOST --env <env> --body <domain>
gh variable set PUBLIC_URL --env <env> --body https://<domain>
gh secret set DEPLOY_SSH_KEY --env <env> < deploy_<env>
gh secret set DEPLOY_KNOWN_HOSTS --env <env> < known_hosts_<env>
```

**Comprobación:** **Settings → Environments → `<env>`** muestra `DEPLOY_HOST`, `PUBLIC_URL`,
`DEPLOY_SSH_KEY` y `DEPLOY_KNOWN_HOSTS`; las variables del repositorio muestran `DEPLOY_TARGET`.
<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

**El servidor de Audit Hub** (los entornos `audit-staging` y `audit-production`):

```
gh variable set AUDIT_DEPLOY_TARGET --body vps
gh variable set DEPLOY_HOST --env audit-<env> --body <domain>
gh variable set PUBLIC_URL --env audit-<env> --body https://<domain>
gh secret set DEPLOY_SSH_KEY --env audit-<env> < deploy_<env>
gh secret set DEPLOY_KNOWN_HOSTS --env audit-<env> < known_hosts_<env>
```

**Comprobación:** **Settings → Environments → `audit-<env>`** muestra los mismos cuatro; las
variables del repositorio muestran `AUDIT_DEPLOY_TARGET`.
<!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

Ahora repite la fase para el otro entorno, y para el otro servidor si el proyecto tiene uno.

---

## El primer despliegue

### Despliega en staging

```
gh workflow run <workflow> --ref main -f environment=staging -f ref=main
gh run watch
```

`<workflow>` es el del servidor ([Los servidores](#los-servidores) lo nombra). La primera vez tarda
15–25 minutos. Los jobs, en orden: Resolve the commit → Gates → Publish (uno por imagen) → Release
to the environment (server).

**Comprobación:** la ejecución termina en verde; su resumen muestra los tres digests de las
imágenes; el último paso muestra `Smoke test passed (public URL only).`; `https://<domain>` se abre
con un certificado válido (el candado).

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

En el servidor del producto, `https://staging.acme.com/release.json` nombra el commit desplegado.
<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

En el servidor de Audit Hub, `https://audit-staging.acme.com/app-config.json` lo muestra como
`release`.
<!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

**Si falla**, según el paso que falla:

- **Gates**: lo mismo que un CI en rojo; abre el log del job que falla.
- **Publish**, "The registry is ghcr.io": `IMAGE_PREFIX` tiene que ser `ghcr.io/<owner>/<repo>` en
  minúsculas. "Scan the pushed image": un aviso HIGH o CRITICAL con arreglo; actualiza la imagen
  base o la dependencia ([security.md](security.md#container-images)).
- **Environment settings**: falta una variable o un secreto del entorno.
- **Deploy on the server**, `Permission denied (publickey)`: la clave pública no está en
  `/home/deploy/.ssh/authorized_keys`, o la clave privada de `DEPLOY_SSH_KEY` no es la correcta.
  `Host key verification failed`: `DEPLOY_KNOWN_HOSTS` no coincide con el servidor.
- **Check the server's deploy files**, "Server files out of date": vuelve a copiar los ficheros.
- `server.env is missing` (u otro `.env`): no están todos los ficheros de despliegue en ese
  servidor.
- `the data services did not start`: PostgreSQL o Redis no arrancó; sus logs en el servidor
  (`docker compose --env-file server.env ps`, y después `docker logs <container>`) nombran la causa,
  normalmente una contraseña ([troubleshooting.md](troubleshooting.md#deployment-and-operations)).
- **The migration failed**: `migrate.env` (contraseña, host), o la base de datos no es accesible.
- **The rollout failed**: el log del paso termina con las últimas líneas de los contenedores
  nuevos, y la release anterior vuelve a arrancar; normalmente es `api.env`.
- **Smoke test**, errores de certificado: el DNS todavía no apunta al servidor, o los puertos 80 y
  443 están cerrados.

<!-- prometeo:end api,audit -->

<!-- prometeo:begin api -->

El runbook de un despliegue fallido:
[incident-response.md](incident-response.md#9-failed-deployment).

<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

El runbook de un despliegue fallido de Audit Hub:
[audit/incident-response.md](audit/incident-response.md#9-failed-deployment).

<!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

### Míralo

Abre lo que sirve staging. Nadie puede iniciar sesión todavía: la base de datos de un servidor no
tiene cuentas.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin landing -->

`https://staging.acme.com` abre la landing, y `/es/` la de español.
<!-- prometeo:end landing -->
<!-- prometeo:begin web -->

`https://staging.acme.com/app/` abre la página de inicio de sesión de la app web.
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

`https://staging.acme.com/app/reset-password` muestra la página que abren los enlaces de la app en
un navegador. Apunta tu `apps/mobile/.env` local a staging
(`EXPO_PUBLIC_API_URL=https://staging.acme.com`: la imagen web reenvía `/api` a la API), y después
`pnpm start`.
<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

`https://audit-staging.acme.com` abre la página de inicio de sesión de Audit Hub.
<!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

### Crea el primer administrador

En el servidor, como `deploy`, en la carpeta del servidor (`cd <folder>`):

```
read -rs PASSWORD
```

Escribe la contraseña (15 caracteres o más; unas cuantas palabras funcionan bien; no se muestra
nada), pulsa Enter, y después:

```
printf '%s' "$PASSWORD" | docker compose --env-file server.env --env-file release.env \
  run --rm -T api node dist/users/create-user.cli.js \
  --email <first admin email> --name "<Name>" --role admin
unset PASSWORD
```

**Comprobación:** muestra `Created the admin account <email> (<id>).`

<!-- prometeo:end api,audit -->
<!-- prometeo:begin web -->

En el producto, inicia sesión en la app web con ese correo y esa contraseña: aparecen **Users** e
**Invitations**, desde donde se invita por correo al resto del equipo.
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

En el producto, inicia sesión desde la app móvil (apuntando a staging): Settings muestra
**Administration**, desde donde se invita por correo al resto del equipo.
<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

En Audit Hub, el primer inicio de sesión configura el segundo factor: escanea el código QR con tu
app de autenticación (o escribe la clave que aparece bajo "Can't scan it?"), introduce su código y
guarda los 10 códigos de recuperación que muestra una sola vez en un sitio que solo tú puedas
abrir; cada uno inicia sesión una vez sin el teléfono.

**Comprobación:** se abre el Overview (vacío hasta que se conecta una aplicación); el menú muestra
Applications, Retention, Integrity, Users e Invitations; la cabecera dice **Live** en unos
segundos. Invita a los demás desde **Invitations** (dirección y rol; los auditores y los
observadores como Member, y después su rol y sus aplicaciones en **Users**), y a un segundo
administrador. Sin correo, cada cuenta se crea con el mismo comando (`--role admin`, `auditor`,
`viewer` o `member`) ([audit/operations.md](audit/operations.md#create-the-first-administrator)).
<!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

### Ensaya un rollback (staging)

Despliega staging una vez más con un commit posterior de `main` (después del siguiente merge): la
build del primer despliegue pasa a ser la release anterior, la que vuelve a poner un rollback. En
el servidor de staging, en su carpeta:

```
./rollback.sh
```

**Comprobación:** muestra `rollback: running <commit of the first deployment>`, y el fichero de la
release de [Despliega en staging](#despliega-en-staging) nombra ese commit; el sitio sigue
funcionando. Después de un despliegue que solo volvió a desplegar la release que ya estaba en
marcha, `rollback.sh` se niega (sale con 2) y nombra la release anterior a esa:
`./rollback.sh --previous` arranca esa. Si la release que vuelve a poner no arranca, lo dice,
vuelve a levantar la release que estaba en marcha y sale con 1: nada queda cambiado a medias.

Después devuelve staging a su estado a través del workflow, como en cualquier despliegue
(`gh workflow run <workflow> --ref main -f environment=staging -f ref=main`).

**Comprobación:** la ejecución termina en verde y el fichero de la release vuelve a nombrar el
commit más reciente. Hacer un rollback es ahora algo que has hecho, no algo sobre lo que has leído.

---

<!-- prometeo:end api,audit -->

## La primera release

### Saca la versión

Fusiona el pull request de release, "chore(main): release <version>". La versión continúa a partir
de `.github/.release-please-manifest.json` (`0.1.0` en un proyecto nuevo): antes de la 1.0.0, un
`fix` genera el siguiente patch y un `feat` el siguiente minor. Para elegir la primera versión,
fusiona antes un pull request con el pie `Release-As: 1.0.0` añadido a su mensaje de commit en el
diálogo de **Squash and merge**. Si el pull request de release ofrece **Update branch**, púlsalo
primero. El workflow **Release** crea el tag `v<version>` y publica la release de GitHub con el
SBOM.

**Comprobación:** `git fetch --tags && git tag` muestra `v<version>`; la página de la release tiene
el SBOM.

<!-- prometeo:begin site -->

---

## Publica el sitio

### En GitHub Pages

1. GitHub → **Settings → Pages → Build and deployment**: **Source** en **GitHub Actions**. Crea el
   entorno `github-pages`: en **Settings → Environments** ponle **Required reviewers** si alguien
   distinto del autor aprueba lo que se publica.
1. Un dominio tuyo (opcional): **Custom domain** en la misma página, con los registros DNS que da
   GitHub, y después **Enforce HTTPS**.
1. Publica la release:

   ```
   gh workflow run deploy-site.yml --ref main -f ref=v<version>
   gh run watch
   ```

**Comprobación:** la ejecución termina en verde, y la dirección de su job **Publish** abre tu
página de inicio; su `/es/`, la de español; una dirección desconocida, la página de no encontrado.
Un sitio de proyecto vive en una carpeta de su host (`https://<owner>.github.io/<repository>/`), y
cada enlace se queda dentro de ella.

### En un servidor tuyo

En lugar de Pages, la imagen del sitio (`apps/site/Dockerfile`, nginx) detrás de tu proxy TLS, con
`SITE_ORIGIN` puesto a su dirección ([site.md](site.md#the-image)). Después de cada despliegue:

```
pnpm smoke --url <address> --platform site --release <commit SHA>
```

**Comprobación:** cada línea del smoke test dice `ok`.

### Vigílalo

Un monitor de disponibilidad en la página de inicio, cada 5 minutos, que avisa a alguien que
actuará.

**Comprobación:** pausa el sitio (o apunta el monitor a una dirección equivocada) y llega la
alerta.

<!-- prometeo:end site -->
<!-- prometeo:begin api,audit -->

### Despliega la release en producción

El mismo tag a staging y después a producción, en cada servidor:

```
gh workflow run <workflow> --ref main -f environment=staging -f ref=v<version>
gh run watch
gh workflow run <workflow> --ref main -f environment=production -f ref=v<version>
```

La ejecución de producción se detiene en **Release to …production (server)** esperando la
aprobación: un revisor la abre en GitHub → **Review deployments** → **Approve and deploy**. Después
crea también el primer administrador en producción
([Crea el primer administrador](#crea-el-primer-administrador)).

**Comprobación:** las dos ejecuciones terminan en verde; producción no compila nada (su resumen
muestra los digests de la ejecución de staging, "built and scanned by run <its id>"); el fichero de
la release de producción nombra el commit del tag. A partir de ahora, cada release se despliega
así, primero en staging.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin mobile -->

---

## La app móvil: EAS y servicios

Todos los comandos `eas` a partir de aquí se ejecutan en `apps/mobile`, donde están `eas.json` y la
configuración de la app: deja una terminal abierta allí.

### El proyecto de EAS

```
cd apps/mobile
eas login
eas init
```

`eas init` crea el proyecto en tu cuenta (u organización) de Expo y muestra su id; no puede editar
`apps/mobile/app.config.ts` por sí mismo. Copia los valores en `APP`:
`easProjectId: '<the id eas init printed>'` y `owner: '<your Expo account or organization>'`.

**Comprobación:** `node scripts/check-eas-project.mjs` (en `apps/mobile`) muestra
`EAS project <id>`. Haz commit a través de un pull request (`chore: link the EAS project`).

### Las variables de entorno de EAS

Para cada entorno de EAS, la URL pública de la API: los servidores del producto (la imagen web
reenvía `/api` a la API, así que la URL es el origen del sitio), staging para `development` y
`preview`:

```
eas env:create --environment production --name EXPO_PUBLIC_API_URL --value https://app.acme.com --visibility plaintext
eas env:create --environment preview --name EXPO_PUBLIC_API_URL --value https://staging.acme.com --visibility plaintext
eas env:create --environment development --name EXPO_PUBLIC_API_URL --value https://staging.acme.com --visibility plaintext
```

Con Sentry, también por entorno: `EXPO_PUBLIC_SENTRY_DSN` (plaintext), `SENTRY_ORG` y
`SENTRY_PROJECT` (plaintext), `SENTRY_AUTH_TOKEN` (`--visibility secret`).

**Comprobación:** `eas env:list --environment production` muestra las variables.

### Las credenciales de firma

EAS las crea y las guarda; nada va al repositorio. `eas credentials -p android` → el perfil de
build `production` → **Keystore → Set up a new keystore**; otra vez para `preview`.
`eas credentials -p ios`: inicia sesión con tu Apple ID cuando te lo pida (registra los bundle ids
y crea el certificado y los perfiles); para cada uno de `production`, `preview` y `development`,
**Build Credentials → Set up all the required credentials**. Las builds internas de iOS solo se
instalan en iPhones registrados: `eas device:create` muestra un enlace que se abre en el iPhone de
cada tester.

**Comprobación:** `eas credentials -p android` y `-p ios` muestran credenciales para cada perfil;
`eas device:list` muestra los iPhones registrados. El Apple Team ID y el bundle identifier van
ahora al `web.env` del servidor del producto
([Copia los ficheros de despliegue al servidor](#copia-los-ficheros-de-despliegue-al-servidor)).

### Los servicios de push y de reporte de errores

Opcional.

- **Push en Android:** la consola de Firebase → tu proyecto → añade una app Android con tu
  identificador → descarga `google-services.json` (nunca hagas commit de él) y guárdalo como
  variable de EAS de tipo fichero, por entorno:
  `eas env:create --environment production --name GOOGLE_SERVICES_JSON --type file --value ./google-services.json --visibility secret`.
  Después Project settings → Service accounts → genera una clave privada (JSON);
  `eas credentials -p android` → `production` → **Google Service Account → Manage your Google
  Service Account Key for Push Notifications (FCM V1)** → súbela.
- **Push en iOS:** `eas credentials -p ios` → `production` → **Push Notifications** → configura una
  clave.
- **Las builds `preview`**, cuyo identificador termina en `.preview`: una segunda app Android en el
  mismo proyecto de Firebase (un `google-services.json` sirve para las dos; guárdalo también en el
  entorno `preview`) y su clave de FCM V1; en iOS, la clave de APNs de tu equipo seleccionada para
  `preview`. Con `PUSH_ENABLED` y `EXPO_ACCESS_TOKEN` en staging, en un teléfono con una build de
  preview: permite las notificaciones en Settings y después cambia la contraseña. Llega el aviso
  ("Your password was changed") y al tocarlo se abre Settings.
- **Sentry:** un proyecto **React Native**; su DSN, el slug de tu organización, el slug del
  proyecto y un token de autenticación (con permisos para releases y source maps) van en las
  variables de EAS de arriba. Para los source maps de las actualizaciones OTA, además:
  `gh variable set SENTRY_ORG --body <org>`, `gh variable set SENTRY_PROJECT --body <project>`, y
  `gh secret set SENTRY_AUTH_TOKEN --env production` (y `--env preview`).

**Comprobación:** en el servidor,
`docker compose --env-file server.env --env-file release.env run --rm -T api node dist/infrastructure/push/push.cli.js status`
muestra `Push is on.`, y la notificación de prueba aparece en él como `delivered`.

### El token para GitHub

expo.dev → tu cuenta u organización → **Settings → Access tokens**: crea un token (para una
organización, un **robot user** con el rol Developer; en cuanto el canal de producción esté
protegido, el de `production` necesita el rol Release Manager). Después:

```
gh secret set EXPO_TOKEN --env preview
gh secret set EXPO_TOKEN --env production
```

**Comprobación:** Settings → Environments → `production` muestra `EXPO_TOKEN`.

---

## Las primeras builds en dispositivos reales

### Una build de desarrollo para tu teléfono

```
eas build --profile development --platform android
eas build --profile development --platform ios
```

Cada una muestra un enlace y un código QR al terminar (unos 15–30 minutos): ábrelo en el teléfono
e instálala. Después, en tu equipo, `pnpm start` y abre la app instalada: se conecta al servidor de
desarrollo de tu equipo (en la misma red Wi-Fi).

**Comprobación:** la app se abre en el teléfono, y el menú de desarrollo aparece al agitarlo.

### Una build de preview para los testers

```
gh workflow run eas-build.yml --ref main -f profile=preview -f platform=all -f ref=main
gh run watch
```

El workflow ejecuta todas las puertas sobre ese commit y después pone las builds en la cola de
EAS; síguelas en expo.dev → tu proyecto → Builds.

**Comprobación:** las builds terminan; los testers las instalan desde la página de la build
(Android: el APK; iPhone: solo los dispositivos registrados) y la app habla con staging. Pruébala
con [definition-of-done.md](definition-of-done.md#devices-and-platforms).

**Si falla:** `No EAS project`: [El proyecto de EAS](#el-proyecto-de-eas) todavía no está en
`main`. `Invalid app configuration: EXPO_PUBLIC_API_URL…`: la variable de EAS de ese entorno.
Errores de credenciales: [Las credenciales de firma](#las-credenciales-de-firma) de ese perfil.
`EXPO_TOKEN` vacío o sin autorización: [El token para GitHub](#el-token-para-github) de ese
entorno.

---

## Las fichas de las tiendas

### Google Play

1. Play Console → **Create app**: el nombre, el idioma por defecto, App, Free o Paid, las
   declaraciones.
1. **Dashboard → Set up your app**, todas las tareas: la URL de la política de privacidad, **app
   access** (una cuenta de prueba para el equipo de revisión), los anuncios, la clasificación del
   contenido, el público objetivo, **data safety** (lo que recoge la app), las demás declaraciones.
1. **Store listing**: la descripción corta y la completa, el icono de 512×512, el gráfico de
   funciones de 1024×500, al menos dos capturas de pantalla de teléfono.
1. **Una cuenta de servicio para los envíos automáticos:** la consola de Google Cloud → el proyecto
   vinculado a Play Console → IAM → **Service accounts → Create** → **Keys → Add key → JSON**. En
   Play Console → **Users and permissions → Invite new users** → el correo de la cuenta de servicio
   → permisos para gestionar las releases de esta app. Después `eas credentials -p android` →
   `production` → **Google Service Account → Upload a Google Service Account Key** para los envíos.

**Comprobación:** el panel muestra hechas las tareas de configuración; `eas credentials -p android`
muestra la clave de envío. En cuanto Play App Signing tenga la clave de firma de la app (después de
la primera subida), su huella SHA-256 y el application id van al `web.env` del servidor del
producto.

### App Store

1. App Store Connect → **Apps → + → New App**: iOS, el nombre, el idioma principal, el bundle id
   que registró EAS (tu identificador, sin sufijo), un SKU.
1. **App Information**: la categoría, los derechos del contenido, la clasificación por edad.
   **Pricing and Availability**. **App Privacy**: los tipos de datos y la URL de la política de
   privacidad.
1. **La clave de la API de App Store Connect**: Users and Access → **Integrations → App Store
   Connect API → Generate API Key** (rol **App Manager**); descarga el `.p8` (solo se puede una
   vez), apunta el Key ID y el Issuer ID. Después `eas credentials -p ios` → `production` → **App
   Store Connect: Manage your API Key**.
1. El **Apple ID** numérico de la app (App Information) en `apps/mobile/eas.json`, en
   `submit.production.ios.ascAppId`, para que los envíos automáticos sepan qué app es (no es un
   secreto). Haz commit a través de un pull request.

**Comprobación:** la ficha de la app existe; `eas credentials -p ios` muestra la clave de la API;
`apps/mobile/eas.json` tiene el `ascAppId`.

---

## La primera publicación en las tiendas

La release tiene su tag y su parte de servidor ya está en producción
([La primera release](#la-primera-release)): la build de producción habla con la API de
producción, que sirve el contrato de esa release.

### La primera subida de Android

Google exige que la primera subida se haga a mano. Compila sin enviar:

```
gh workflow run eas-build.yml --ref main -f profile=production -f platform=android -f ref=v<version>
```

Un revisor aprueba la ejecución (**Review deployments**). Cuando la build termine en expo.dev,
descarga el `.aab`. Play Console → **Testing → Internal testing → Create new release** → súbelo,
las notas de la versión → **Save → Review release → Start rollout to Internal testing**. Añade a tus
testers en la pestaña **Testers** y comparte el enlace de participación.

**Comprobación:** los testers la instalan desde el enlace de participación, y funciona contra la
API de producción.

### Cada build posterior: envío automático

```
gh workflow run eas-build.yml --ref main -f profile=production -f platform=all -f ref=<tag> -f submit=true
```

Después de la aprobación y de la build, EAS hace el envío: Android a la pista interna **como
borrador** (Play Console → Internal testing → el borrador → **Start rollout**), iOS a
**TestFlight** (los testers internos la reciben después del procesamiento de Apple, 10–30
minutos). Para la primera versión, ejecútalo para iOS: `-f platform=ios -f submit=true`.

**Comprobación:** la build aparece en las pruebas internas de Play Console y en TestFlight; los
testers la instalan y funciona contra la API de producción.

### Protege el canal de actualizaciones de producción

La primera build de producción creó el canal `production`. Si la cuenta tiene canales protegidos
(una beta privada del plan Enterprise de Expo; sin ellos, sáltate este paso: el revisor del entorno
`production` sigue siendo la puerta), permite publicar en él solo a un Release Manager o superior:
`eas channel:protect` (elige `production`).

**Comprobación:** `eas channel:view production` lo muestra protegido. A partir de ahora, el
`EXPO_TOKEN` del entorno `production` tiene que pertenecer a un Release Manager.

### Publica la app

- **Google Play:** desde las pruebas internas, **promociona** la release a las pruebas cerradas
  (cuentas personales: los 12 testers durante 14 días), y después a **Production** con un
  **lanzamiento escalonado** (staged rollout; el 10 %, por ejemplo), subiéndolo mientras se
  mantenga la tasa sin crashes (Android vitals).
- **App Store:** la página de la versión → la build de TestFlight, **What's New**, las capturas de
  pantalla, las notas para la revisión con la cuenta de prueba → **Add for Review → Submit**. Elige
  **phased release**. La revisión suele tardar uno o dos días.

**Comprobación:** la app se descarga de las dos tiendas; Settings → About en una instalación desde
la tienda muestra tu versión y tu build. Después rellena las páginas de las tiendas en la landing
(`apps/landing/src/lib/stores.ts`) y los enlaces a las tiendas de la pantalla de actualización
(variables de EAS).

---

## Actualizaciones over-the-air

### Publica un cambio de JavaScript

1. Un cambio de JavaScript pequeño y visible (un texto) a través de un pull request, fusionado.
1. Primero a preview:
   `gh workflow run eas-update.yml --ref main -f channel=preview -f ref=main -f message="Fix the settings text" -f rollout=100`.
1. En una build de preview: abre la app, ciérrala del todo y vuelve a abrirla (la actualización se
   descarga en segundo plano y se aplica en el siguiente arranque). Settings → About muestra el
   nuevo id de **Update**.
1. Después producción, empezando por poco:
   `gh workflow run eas-update.yml --ref main -f channel=production -f ref=main -f message="Fix the settings text" -f rollout=10`.
   Tras un día sin errores nuevos: `eas update:edit` → súbelo al 100 %.

Solo el JavaScript y los assets se publican así; un cambio nativo necesita una build nueva
([releases.md](releases.md#what-can-ship-as-an-ota-update)).

### Ensaya el rollback de una actualización (preview)

`eas update:list --branch preview`: apunta el group id de la actualización anterior a la última, y
después:

```
gh workflow run eas-rollback.yml --ref main -f channel=preview -f target=earlier-update -f group=<group id> -f message="Rollback rehearsal"
```

**Comprobación:** después de dos reinicios, la app de preview muestra el id de la actualización
anterior en Settings → About.
<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

---

## Conecta una aplicación a Audit Hub

Audit Hub está en marcha; ahora una aplicación le envía sus eventos. Empieza por la primera que
elegiste y por el staging de Audit Hub; después, los mismos pasos para producción, como un registro
nuevo. El procedimiento completo, con cada variable y los flujos que hay que registrar:
[audit/connection-guide.md](audit/connection-guide.md).

### Registra la aplicación

Con la sesión iniciada en Audit Hub como administrador: **Applications → Register an application**,
con su nombre, su slug y su entorno, y su URL de webhook (opcional:
`https://<the project's host>/api/audit/webhooks`, para las alertas, "Was it you?" y las acciones
de respuesta). Te pide tu contraseña y un código nuevo. La página siguiente muestra las variables
de la aplicación **una sola vez** (`AUDIT_HUB_URL`, `AUDIT_HUB_APP`, `AUDIT_HUB_KEY_ID`,
`AUDIT_HUB_KEY_SECRET`, `AUDIT_HUB_PSEUDONYM_KEY`, `AUDIT_HUB_WEBHOOK_SECRET`): cópialas al gestor
de contraseñas antes de salir de ella. Después, si así lo decidiste, **Retention** → los días de
cada clase, y **Users** → las aplicaciones que ve cada auditor u observador.

**Comprobación:** **Applications** la muestra; `AUDIT_HUB_URL` es la dirección del propio Audit
Hub.

### Instala el conector

Desde esta copia del repositorio, en un tag de release, con las dependencias del proyecto
instaladas. `--target` es la raíz del proyecto: otra copia (`--target ../my-project`), o este mismo
repositorio cuando también contiene el producto (`--target .`):

```
pnpm connector add --target <project>
```

Después, en el proyecto: su migración de base de datos (`pnpm db:migrate`), `pnpm contract`, y los
flujos que hay que registrar ([Integration points](audit/connection-guide.md#integration-points)).
Su app web y su app móvil reciben sus propios conectores con `--kind spa` y `--kind expo`
([audit/connection-guide.md](audit/connection-guide.md#the-mobile-app)). Haz commit de
`audit-connector.json` y de `.audit-connector/` con lo demás, a través del pull request del
proyecto.

**Comprobación:** el `pnpm verify` del proyecto pasa; `pnpm connector status --target <project>`
muestra la versión instalada.

### Actívalo

Pon las variables del registro en el entorno del proyecto (su almacén de secretos, o el `api.env`
de su servidor) y vuelve a desplegar el proyecto.

**Comprobación**, en Audit Hub: en un minuto, el **Overview** muestra la aplicación con su último
heartbeat; un inicio de sesión en el proyecto (una contraseña incorrecta también cuenta) aparece en
**Events**; con una URL de webhook, la página de la aplicación → **Webhooks** → **Send a test**
muestra `delivered`; la **SOC view** muestra la fuente como **Active**. Detén el proyecto: pasado
el tiempo límite de su heartbeat, la fuente pasa a **Disconnected** y se abre una alerta
`source_silent`; vuelve a arrancarlo y la alerta se resuelve sola.

**Si falla:** que no haya heartbeat después de unos minutos significa que el proyecto no llega a
Audit Hub o que Audit Hub lo rechaza. Comprueba que todas las variables están definidas, sin nada
cortado; con las métricas del proyecto activadas, `app_audit_hub_requests_total` dice cómo terminan
sus peticiones ([Observability](audit/connection-guide.md#observability)).
<!-- prometeo:end audit -->

---

<!-- prometeo:begin api,audit -->

## Monitorización y alertas

### Los reportes de errores (Sentry)

Un proyecto de Sentry por app; cada DSN va donde lo lee su app. Después de cambiar los ficheros
`.env` de un servidor, vuelve a crear allí sus contenedores:
`docker compose --env-file server.env --env-file release.env up -d --wait`.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

**La API del producto:** un proyecto **Node.js**; `SENTRY_DSN=<DSN>` en el `api.env` de cada
servidor del producto. **Comprobación:** la primera línea del log de la API dice
`error tracking on` (`docker compose --env-file server.env --env-file release.env logs api | head`).
<!-- prometeo:end api -->
<!-- prometeo:begin web -->

**La app web:** un proyecto **Browser JavaScript**; `WEB_SENTRY_DSN=<DSN>` en `web.env`.
**Comprobación:** `https://app.acme.com/app/app-config.json` muestra el DSN.
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

**La app móvil:** su proyecto React Native se configura en las variables de EAS
([Los servicios de push y de reporte de errores](#los-servicios-de-push-y-de-reporte-de-errores)).
**Comprobación:** un error de prueba desde una build de preview llega a Sentry.
<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

**Audit Hub:** un proyecto **Node.js** para su API (`SENTRY_DSN` en `api.env`) y uno **Browser
JavaScript** para su panel (`WEB_SENTRY_DSN` en `panel.env`). **Comprobación:**
`https://audit.acme.com/app-config.json` muestra el DSN del panel; el log de la API dice
`error tracking on`.
<!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

En Sentry, reglas de alerta para las incidencias nuevas y para un pico de errores
([alerting.md](alerting.md)).

### La disponibilidad

En tu monitor de disponibilidad, comprobaciones cada minuto desde varias regiones, con alertas a
las personas que vigilan (correo y una notificación en el teléfono):

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

**El producto:** `https://app.acme.com/healthz` (el servidor web) y
`https://app.acme.com/release.json` (se sirve la release); con Terraform, la primera ya existe.
<!-- prometeo:end api -->
<!-- prometeo:begin mobile -->

Con la app móvil, también `https://app.acme.com/.well-known/assetlinks.json` en cuanto la
identidad de la app esté configurada.
<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

**Audit Hub:** `https://audit.acme.com/healthz` y `https://audit.acme.com/app-config.json`.
<!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

**Comprobación:** cada comprobación aparece como "up"; la notificación de prueba del monitor llega
a todas las personas de la lista. Detén una API de staging unos minutos: la comprobación salta.

### Dashboards, alertas y logs

Los dashboards y las reglas de alerta de `observability/`, cargados en tu backend
([observability.md](observability.md#use-them-with-your-backend)), sus notificaciones enrutadas
por severidad ([alerting.md](alerting.md)), y la tabla de contactos de
[incident-response.md](incident-response.md#roles-and-contacts) rellena. Los logs de los
contenedores se quedan en cada servidor (`docker compose … logs`), rotados: cinco ficheros de 10 MB
por contenedor; para más de un servidor, o para buscar en ellos, un servicio de logs
([observability.md](observability.md)).

<!-- prometeo:end api,audit -->
<!-- prometeo:begin mobile -->

**La app móvil:** Play Console → Android vitals y App Store Connect → TestFlight / Xcode Organizer
(crashes, ANR y bloqueos por versión); después de cada actualización, `eas update:insights`; quién
responde a las reseñas de las tiendas.
<!-- prometeo:end mobile -->

<!-- prometeo:begin api,audit -->

**Comprobación:** alguien del equipo recibe las alertas de Sentry y las de los servidores.

---

## Antes de los usuarios reales

Repasa [production-readiness.md](production-readiness.md) con el equipo y marca cada línea con su
evidencia. Las que esta guía todavía no ha cubierto:

- [ ] [definition-of-done.md](definition-of-done.md) se cumple en cada funcionalidad publicada.
- [ ] **Un simulacro de restauración** de cada base de datos: con la base de datos en el servidor,
      la última copia de seguridad nocturna en una base de datos nueva allí y la copia fuera del
      servidor en su sitio
      ([disaster-recovery.md](disaster-recovery.md#the-servers-own-database)); con una gestionada,
      la última copia de seguridad en una instancia nueva. Apunta cuánto tardó.
- [ ] **Un rollback ensayado** en staging
      ([Ensaya un rollback (staging)](#ensaya-un-rollback-staging)).
- [ ] **Las alertas y los SLO** acordados ([alerting.md](alerting.md)); los contactos de
      [incident-response.md](incident-response.md) rellenos.
- [ ] **Lo legal**: la política de privacidad, los términos, el aviso de cookies, según exija tu
      mercado.
- [ ] **La aprobación de producción** en GitHub tiene al menos un revisor que no es el autor.

<!-- prometeo:end api,audit -->

      <!-- prometeo:begin api -->

- [ ] `pnpm smoke --url https://app.acme.com` pasa contra producción.
      <!-- prometeo:end api -->
      <!-- prometeo:begin mobile -->
- [ ] Probada en un teléfono Android pequeño o antiguo y en un iPhone reciente, con el tamaño de
      letra más grande, el modo oscuro, TalkBack y VoiceOver, y el modo avión en mitad de una
      petición ([accessibility.md](accessibility.md#manual-testing)).
- [ ] Los formularios de privacidad de las tiendas (data safety, App Privacy) coinciden con lo que
      recogen la app y sus SDK; [store-compliance.md](store-compliance.md) se cumple en las dos
      tiendas.
- [ ] Las cuentas se pueden borrar desde la app (un requisito de la App Store); la cuenta de prueba
      de los revisores funciona en producción.
- [ ] `pnpm smoke --url https://app.acme.com --require-app-links` pasa; las builds y las
      actualizaciones de producción requieren un revisor, y el canal de producción está protegido
      donde la cuenta lo permite.
- [ ] El objetivo de sesiones sin crashes acordado (por ejemplo, el 99,5 % de las sesiones) y
      vigilado.
      <!-- prometeo:end mobile -->
      <!-- prometeo:begin audit -->
- [ ] Audit Hub: el asesor legal ha revisado los documentos de
      [audit/privacy/](audit/privacy/README.md) y el contrato de encargado del tratamiento está
      firmado con cada cliente; la retención de cada aplicación definida; una aplicación de prueba
      conectada de principio a fin; los canales de alerta probados con una alerta real (diez
      contraseñas incorrectas para una cuenta de la aplicación de prueba disparan
      `brute_force_account` en cinco minutos).
- [ ] Audit Hub: el último digest del checkpoint de integridad se guarda fuera de él: la página
      **Integrity**, o en el servidor de producción
      `docker compose --env-file server.env --env-file release.env run --rm -T api node dist/integrity/audit.cli.js checkpoint`,
      que muestra `Checkpoint <id>: <digest>`.
      <!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

**Comprobación:** el bloque de firma al final de production-readiness.md está rellenado.

---

<!-- prometeo:end api,audit -->

## El ciclo diario

Cada cambio, por el mismo camino:

<!-- prometeo:begin api,audit -->

| Paso                   | Haz                                                                                                                                                         | Comprobación                            |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| 1. Empieza             | `git switch main && git pull && pnpm install`, `pnpm db:migrate --app <api>` cuando llegó una migración, `pnpm dev`                                         | las apps funcionan en local             |
| 2. Rama                | `git switch -c feat/<short-description>` (o `fix/…`, `chore/…`)                                                                                             | `git branch` la muestra                 |
| 3. Cambio              | el código y los tests juntos ([how-to.md](how-to.md)); un cambio de esquema: `pnpm db:migrate --app <api> --name <name>`; un cambio de API: `pnpm contract` | hace lo que pide la issue               |
| 4. Verifica            | `pnpm verify`; `pnpm test:integration` para los cambios de API, `pnpm test:e2e` para los flujos de usuario                                                  | todo en verde                           |
| 5. Commit              | `git add -A && git commit -m "feat(<area>): <what>"`                                                                                                        | los hooks pasan                         |
| 6. Push y pull request | `git push -u origin HEAD && gh pr create --fill`; el impacto en la release, en la plantilla                                                                 | **CI passed** en verde                  |
| 7. Revisión            | un compañero lo revisa; responde a cada comentario                                                                                                          | aprobado                                |
| 8. Merge               | **Squash and merge**                                                                                                                                        | el pull request de release se actualiza |
| 9. Release             | fusiona el pull request de release cuando quieras una versión                                                                                               | un tag `vX.Y.Z`                         |
| 10. Despliegue         | el tag a staging, probado, y después a producción (con aprobación), en cada servidor                                                                        | el smoke test en verde en los dos       |
| 11. Vigila             | Sentry y el monitor de disponibilidad durante la hora siguiente                                                                                             | ningún error nuevo                      |

Si producción falla después de un despliegue: `./rollback.sh` en el servidor, y después corrige
hacia delante con un pull request nuevo ([deploy-vps.md](deploy-vps.md#roll-back)).

<!-- prometeo:end api,audit -->
<!-- prometeo:begin site -->

| Paso                   | Haz                                                                                                           | Comprobación                            |
| ---------------------- | ------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| 1. Empieza             | `git switch main && git pull && pnpm install`, `pnpm dev`                                                     | el sitio funciona en local              |
| 2. Rama                | `git switch -c feat/<short-description>` (o `fix/…`, `chore/…`)                                               | `git branch` la muestra                 |
| 3. Cambio              | los textos en los dos idiomas, los proyectos en los dos idiomas, el código con sus tests ([site.md](site.md)) | hace lo que pide la issue               |
| 4. Verifica            | `pnpm verify`; `E2E_SUITES=site pnpm test:e2e` para las páginas                                               | todo en verde                           |
| 5. Commit              | `git add -A && git commit -m "feat(site): <what>"`                                                            | los hooks pasan                         |
| 6. Push y pull request | `git push -u origin HEAD && gh pr create --fill`; el impacto en la release, en la plantilla                   | **CI passed** en verde                  |
| 7. Revisión            | un compañero lo revisa; responde a cada comentario                                                            | aprobado                                |
| 8. Merge               | **Squash and merge**                                                                                          | el pull request de release se actualiza |
| 9. Release             | fusiona el pull request de release cuando quieras una versión                                                 | un tag `vX.Y.Z`                         |
| 10. Publica            | **Deploy the site** con el tag, o la imagen del tag en tu servidor                                            | las páginas nuevas en su dirección      |

Si el sitio publicado falla: publica de nuevo el tag anterior, y después corrige hacia delante con
un pull request nuevo.

<!-- prometeo:end site -->
<!-- prometeo:begin mobile -->

La app móvil se publica después del paso 9 de una de dos maneras: un cambio solo de JavaScript,
como una actualización de EAS a `preview`, probada, y después a `production` con un lanzamiento
escalonado; un cambio nativo, o una versión para las tiendas, como una build de EAS de `preview`,
probada, y después de `production` con envío, promocionada en las tiendas.
<!-- prometeo:end mobile -->

---

## El calendario de mantenimiento

<!-- prometeo:begin api,audit -->

| Cuándo                                   | Haz                                                                                                                                                                                                                                                                                               |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cada semana                              | Aprueba los pull requests de Dependabot (los de patch y minor se fusionan solos cuando CI está en verde; los major y las actualizaciones de workflows, a mano); lee los resultados de DAST (los lunes); con la base de datos en un servidor, las copias de seguridad sanas y copiadas fuera de él |
| Cada mes                                 | En cada servidor: `docker image prune`, y `docker image rm` de las imágenes de release que no nombran `release.env` ni `release.previous.env`; reinicia si existe `/var/run/reboot-required` ([deploy-vps.md](deploy-vps.md#keep-the-server-healthy))                                             |
| Cada trimestre                           | Un simulacro de restauración; revisa las alertas; la caducidad de `RELEASE_PLEASE_TOKEN`, si está definido; lo que Dependabot nunca propone: las versiones major LTS de Node.js (cada octubre), pnpm, y las major de PostgreSQL y Redis ([ci-cd.md](ci-cd.md#keeping-the-stack-current))          |
| Cuando un secreto puede haberse filtrado | Rótalo de inmediato ([security.md](security.md#secret-rotation))                                                                                                                                                                                                                                  |
| Después de cada incidente                | Un postmortem breve; actualiza el runbook y las alertas                                                                                                                                                                                                                                           |

Esto vale para todos los servidores del proyecto.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin site -->

| Cuándo                                   | Haz                                                                                                                                                                                                                                               |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cada semana                              | Aprueba los pull requests de Dependabot (los de patch y minor se fusionan solos cuando CI está en verde; los major y las actualizaciones de workflows, a mano)                                                                                    |
| Cada trimestre                           | La caducidad de `RELEASE_PLEASE_TOKEN`, si está definido; lo que Dependabot nunca propone: las versiones major LTS de Node.js (cada octubre) y pnpm ([ci-cd.md](ci-cd.md#keeping-the-stack-current)); que los proyectos y los textos sigan al día |
| Cuando un secreto puede haberse filtrado | Rótalo de inmediato ([SECURITY.md](../SECURITY.md))                                                                                                                                                                                               |

<!-- prometeo:end site -->
<!-- prometeo:begin mobile -->

La app móvil añade: en cada release, una build de preview probada en dispositivos antes de
producción; en cada SDK de Expo (unos tres al año), la actualización, un SDK cada vez
([releases.md](releases.md#expo-sdk-upgrades)); cada trimestre, la caducidad de `EXPO_TOKEN`; cada
año, la membresía de Apple Developer y el certificado de distribución (`eas credentials -p ios`)
renovados antes de que caduquen; cada agosto, el plazo del nivel de API objetivo de Google Play
cumplido con una build de un SDK de Expo actual.
<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

Audit Hub añade: cada mes, los nuevos ficheros de geolocalización de IP en cada servidor; según lo
decidido, el último digest de checkpoint copiado a su sitio fuera de Audit Hub.
<!-- prometeo:end audit -->

---

## Cuando algo no está en esta guía

- Un mensaje de error: [troubleshooting.md](troubleshooting.md) (busca unas palabras del mensaje).
- Cómo funciona algo, todos los comandos: [manual.es.md](manual.es.md).
- Un cambio que haces a menudo (una tabla, un endpoint, una página, una pantalla, una variable):
  [how-to.md](how-to.md).
  <!-- prometeo:begin api,audit -->
- Los servidores, sus copias de seguridad, un incidente: [deploy-vps.md](deploy-vps.md),
  [disaster-recovery.md](disaster-recovery.md), [incident-response.md](incident-response.md).
- Los workflows y los ajustes de GitHub: [ci-cd.md](ci-cd.md). La seguridad:
  [SECURITY.md](../SECURITY.md), [security.md](security.md).
  <!-- prometeo:end api,audit -->
  <!-- prometeo:begin site -->
- El sitio de portafolio, sus páginas, su publicación: [site.md](site.md).
- Los workflows y los ajustes de GitHub: [ci-cd.md](ci-cd.md). La seguridad:
  [SECURITY.md](../SECURITY.md).
  <!-- prometeo:end site -->
  <!-- prometeo:begin api -->
- La API del producto: [architecture.md](architecture.md), [api-conventions.md](api-conventions.md),
  [database.md](database.md), [error-handling.md](error-handling.md).
  <!-- prometeo:end api -->
  <!-- prometeo:begin mobile -->
- Las builds, las versiones, las tiendas y las actualizaciones en detalle:
  [releases.md](releases.md); los flujos end-to-end: [testing.md](testing.md#end-to-end).
  <!-- prometeo:end mobile -->
  <!-- prometeo:begin audit -->
- Audit Hub: [audit/operations.md](audit/operations.md); conectar una aplicación, su app web o su
  app móvil: [audit/connection-guide.md](audit/connection-guide.md); una solicitud de privacidad,
  alguien que se va, el final de una aplicación:
  [audit/operations.md](audit/operations.md#privacy-requests-accounts-and-the-end-of-an-application).
  <!-- prometeo:end audit -->
