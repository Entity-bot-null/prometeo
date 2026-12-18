# Guía rápida

Cómo poner en marcha tu proyecto en tu computadora, paso a paso y en orden.

- Cada paso dice qué hacer y trae los comandos listos para copiar.
- Escribe los comandos en una terminal, dentro de la carpeta del proyecto. En Windows, usa **Git
  Bash**.
- **Resultado** dice lo que deberías ver. Si ves otra cosa, ve a [Si algo falla](#si-algo-falla).

Para más detalle: la [guía paso a paso](step-by-step.es.md), que sigue hasta producción, y el
[manual](manual.es.md), con todos los comandos.
<!-- prometeo:begin template -->

> **Estás en la plantilla.** Esta guía muestra los pasos de todas las apps: haz solo los de lo que
> elijas en el [paso 2](#paso-2-consigue-el-código). Al crear tu proyecto, la guía se queda solo
> con los suyos.

<!-- prometeo:end template -->

## Paso 1. Instala las herramientas

Solo la primera vez en cada computadora. Después de instalar cada una, abre una terminal nueva y
comprueba que responde.

**Git.** Descárgalo de https://git-scm.com (en Windows trae Git Bash).

```sh
git --version
```

Resultado: un número de versión.

**Node.js 24.** Descarga la versión 24 LTS de https://nodejs.org.

```sh
node --version
```

Resultado: `v24.15.0` o un número mayor.

**pnpm.** Viene con Node.js; solo hay que activarlo. En Linux o macOS, si da un error de permisos,
pon `sudo` delante.

```sh
corepack enable
```

**GitHub CLI.** Descárgalo de https://cli.github.com y después inicia sesión con tu cuenta.

```sh
gh auth login
```

Resultado: al final, `Logged in as` y tu usuario.

**VS Code** (opcional). Descárgalo de https://code.visualstudio.com: al abrir el proyecto te ofrece
sus extensiones.
<!-- prometeo:begin api,audit -->

**Docker**, para las bases de datos. Instala Docker Desktop de https://www.docker.com (en Linux,
Docker Engine con Compose). Ábrelo y espera a que diga que está en marcha.

```sh
docker compose version
```

Resultado: `Docker Compose version v2…`.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin mobile -->

### Para la app móvil (Android)

**Android Studio.** Descárgalo de https://developer.android.com/studio. Ábrelo una vez y acepta la
configuración estándar: instala el SDK de Android.

**JDK 17.** Descarga Temurin 17 de https://adoptium.net. Tiene que ser la versión 17.

**Las variables de entorno.** En Linux, añade estas líneas al final de `~/.bashrc` (en macOS, de
`~/.zshrc`, con `$HOME/Library/Android/sdk` como `ANDROID_HOME`), cambia la ruta del JDK por la
tuya y abre una terminal nueva. En Windows, crea las mismas variables en **Configuración del
sistema → Variables de entorno**.

```sh
export ANDROID_HOME="$HOME/Android/Sdk"
export JAVA_HOME="/ruta/al/jdk-17"
export PATH="$ANDROID_HOME/platform-tools:$PATH"
```

**Tu teléfono.** Activa la depuración USB: **Ajustes → Acerca del teléfono**, toca siete veces
**Número de compilación**; después **Ajustes → Sistema → Opciones de desarrollador → Depuración por
USB**. Conéctalo por USB y acepta en él el aviso "¿Permitir la depuración por USB?".

```sh
adb devices
java -version
```

Resultado: tu teléfono aparece con la palabra `device` al lado, y Java dice `17`.

<!-- prometeo:end mobile -->

## Paso 2. Consigue el código

Una vez por proyecto y computadora.
<!-- prometeo:begin template -->

**Crea tu repositorio.** En GitHub, abre el repositorio de la plantilla y pulsa **Use this template
→ Create a new repository**. Ponle un nombre (por ejemplo `mi-app`), elige privado o público y pulsa
**Create repository**.

<!-- prometeo:end template -->

**Descárgalo.** Cambia `TU_USUARIO/mi-app` por tu usuario de GitHub y el nombre del repositorio.

```sh
gh repo clone TU_USUARIO/mi-app
cd mi-app
```

**Instala sus dependencias.** La primera vez tarda unos minutos.

```sh
pnpm install
```

Resultado: al final, `Done in …`.
<!-- prometeo:begin template -->

**Elige qué tendrá tu proyecto.**

```sh
pnpm prometeo init
```

Aparece un menú, `What will this project have?`, con cinco opciones:

- Muévete con las **flechas**.
- Marca o desmarca con la **barra espaciadora**.
- Confirma con **Enter**. **Esc** sale sin tocar nada.

Qué marcar según lo que quieras:

- Solo una app móvil: **Mobile app**.
- Solo una app web: **Web app**.
- App móvil y web, con página de presentación: **Mobile app**, **Web app** y **Landing page**.
- Solo una página de presentación: **Landing page**.
- Una app con su propio registro de auditoría: **Mobile app** o **Web app**, y **Audit Hub**.
- Un portafolio personal: **Portfolio**, sola.

Lo que necesita cada opción se añade sola: la app móvil trae la API y las páginas que exigen las
tiendas, y la app web trae la API. Después:

1. Escribe el nombre del proyecto, en minúsculas y con guiones (por ejemplo `mi-app`), y pulsa
   **Enter**.
2. Lee el resumen de lo que va a borrar, escribe `y` y pulsa **Enter**.

Resultado: tras uno o dos minutos, `The project is consistent.`

**Guárdalo en GitHub.**

```sh
git add -A
git commit -m "chore: shape the project"
git push
```

Resultado: el commit pasa sus comprobaciones y `git push` termina sin errores.

<!-- prometeo:end template -->

## Paso 3. Prepáralo y arráncalo

La primera vez en cada computadora, sigue los apartados en orden.
<!-- prometeo:begin api,audit -->

### La configuración y las bases de datos

Con Docker Desktop abierto, copia la configuración general y arranca los servicios (la base de
datos, Redis y un buzón de correo de pruebas):

```sh
cp .env.example .env
pnpm services:up
```

Resultado: cada contenedor termina en `Healthy`.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

### La API

Crea su configuración con un secreto nuevo, y después sus tablas y sus cuentas de prueba:

```sh
cp apps/api/.env.example apps/api/.env
node -e "const fs=require('fs'),f='apps/api/.env';fs.writeFileSync(f,fs.readFileSync(f,'utf8').replace(/^JWT_ACCESS_SECRET=$/m,'JWT_ACCESS_SECRET='+require('crypto').randomBytes(32).toString('hex')))"
pnpm db:migrate --app api
pnpm db:seed --app api
```

Resultado: al final, `Seeded:` con `admin admin@example.com` y `member member@example.com`.

Las contraseñas son `admin-password` y `member-password`, y solo sirven en tu computadora.

<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

### Audit Hub

Lo mismo, con su configuración, su secreto y su base de datos:

```sh
cp apps/audit-api/.env.example apps/audit-api/.env
node -e "const fs=require('fs'),f='apps/audit-api/.env';fs.writeFileSync(f,fs.readFileSync(f,'utf8').replace(/^JWT_ACCESS_SECRET=$/m,'JWT_ACCESS_SECRET='+require('crypto').randomBytes(32).toString('hex')))"
pnpm db:migrate --app audit-api
pnpm db:seed --app audit-api
```

Resultado: al final, `Seeded:` con cuatro cuentas, una por rol (`admin@example.com` /
`admin-password` y otras tres).

<!-- prometeo:end audit -->
<!-- prometeo:begin mobile -->

### La app móvil

Copia su configuración; ya apunta a la API de tu computadora:

```sh
cp apps/mobile/.env.example apps/mobile/.env
```

<!-- prometeo:end mobile -->

### Arranca todo

Con un solo comando. Deja esta terminal abierta mientras trabajas:

```sh
pnpm dev
```

Resultado: los mensajes de cada app y, debajo, un recuadro con sus direcciones. `Ctrl+C` lo detiene
todo.

## Paso 4. Ábrelo

Con `pnpm dev` en marcha, abre cada dirección en el navegador.
<!-- prometeo:begin api -->

### La API

- Su documentación: http://127.0.0.1:3070/api/docs
- Los correos que envía llegan a un buzón de pruebas: http://localhost:8070 (nada sale de tu
  computadora).

<!-- prometeo:end api -->
<!-- prometeo:begin web -->

### La app web

- Ábrela: http://localhost:5170/app/
- Entra con `member@example.com` y la contraseña `member-password`.
- Resultado: **Welcome, Member**. Con `admin@example.com` y `admin-password` ves además **Users** e
  **Invitations**.

<!-- prometeo:end web -->
<!-- prometeo:begin landing -->

### La landing

- En inglés: http://localhost:4370
- En español: http://localhost:4370/es/

<!-- prometeo:end landing -->
<!-- prometeo:begin audit -->

### Audit Hub

- El panel: http://localhost:5171
- Entra con `admin@example.com` y la contraseña `admin-password`.
- El código de seis cifras te lo da este comando, en otra terminal:

```sh
pnpm dev:totp
```

Para ver el panel con datos de ejemplo, ejecuta una vez, en otra terminal y con `pnpm dev` en
marcha:

```sh
pnpm dev:demo
```

<!-- prometeo:end audit -->
<!-- prometeo:begin site -->

### El portafolio

- En inglés: http://localhost:4371
- En español: http://localhost:4371/es/
- Se recarga solo cada vez que guardas un cambio.

<!-- prometeo:end site -->
<!-- prometeo:begin mobile -->

### La app móvil, en tu teléfono

Con `pnpm dev` en marcha y el teléfono conectado por USB, abre una **segunda terminal**. Primero,
deja que el teléfono llegue a la API de tu computadora (repítelo cada vez que conectes el teléfono):

```sh
adb reverse tcp:3070 tcp:3070
```

Después, compila la app y ábrela en el teléfono. La primera vez tarda entre 10 y 20 minutos y usa
mucha memoria: cierra antes los programas pesados.

```sh
pnpm android
```

Resultado: en el teléfono se abre **Welcome**. Toca **Get started**, entra con
`member@example.com` y `member-password`, y verás **Hello, Member**.

En un Mac, para iPhone, usa `pnpm ios` en lugar de `pnpm android` (el simulador no necesita
`adb reverse`).

<!-- prometeo:end mobile -->

## Paso 5. Comprueba que todo está bien

Una vez ahora. Detén `pnpm dev` con `Ctrl+C` y ejecuta:

```sh
pnpm verify
```

Resultado: tras varios minutos, termina sin ningún error. Revisa el formato, el lint, los tipos, los
tests, la compilación y la seguridad, lo mismo que GitHub revisa en cada cambio. Si pasa aquí, tu
computadora está lista.

## Paso 6. Cada día

**Para empezar**, en la carpeta del proyecto:
<!-- prometeo:begin api,audit -->

Abre antes Docker Desktop y espera a que diga que está en marcha.

<!-- prometeo:end api,audit -->

```sh
pnpm dev
```

Eso arranca todo lo que se abre en el navegador.
<!-- prometeo:begin mobile -->

Para la app del teléfono, en otra terminal (ya no hace falta compilarla):

```sh
adb reverse tcp:3070 tcp:3070
pnpm start
```

Después, abre la app que ya está instalada en el teléfono.

<!-- prometeo:end mobile -->

**Para terminar**, pulsa `Ctrl+C` en cada terminal.
<!-- prometeo:begin api,audit -->

Para apagar también las bases de datos (sus datos se conservan para el día siguiente):

```sh
pnpm db:down
```

<!-- prometeo:end api,audit -->

**Para guardar tus cambios**: una rama, tus commits y un pull request a `main`, como explica
[De una rama a main](manual.es.md#de-una-rama-a-main).

## Paso 7. Hazlo tuyo

Todo lo que es propio de cada proyecto (el nombre, los textos, los correos, la marca) está marcado
como **REQUIERE CONFIGURACIÓN**. Este comando te dice dónde está cada cosa:

```sh
git grep -n "REQUIERE CONFIGURACIÓN"
```

Cambia cada una por lo de tu proyecto. Para publicarlo después (GitHub, servidores, tiendas o tu
sitio), sigue la guía paso a paso desde [Súbelo a GitHub](step-by-step.es.md#súbelo-a-github).

## Si algo falla

**`pnpm: command not found`.** Actívalo otra vez (en Linux o macOS, con `sudo` delante si hace
falta) y abre una terminal nueva:

```sh
corepack enable
```

**`node --version` muestra una versión anterior a la 24.** Instala Node.js 24 o, si usas nvm:

```sh
nvm install 24
nvm use 24
```

**`pnpm prometeo` dice `the working tree has uncommitted changes`.** Tienes cambios sin guardar.
Míralos, guárdalos con un commit o descártalos, y vuelve a ejecutarlo:

```sh
git status
```

**`address already in use` al arrancar `pnpm dev`.** Otro programa usa ese puerto, a menudo otro
proyecto creado con esta plantilla. Detén ese otro proyecto con `Ctrl+C` en su terminal.
<!-- prometeo:begin api,audit -->

**`port is already allocated` en `pnpm services:up`.** Otro proyecto tiene sus bases de datos en
marcha. Ve a su carpeta y apágalas:

```sh
pnpm db:down
```

Si necesitas los dos proyectos a la vez, pon otros puertos en el `.env` de la raíz de este proyecto
(`DB_PORT=5471`, `REDIS_PORT=6471`, `MAILPIT_SMTP_PORT=1071`, `MAILPIT_UI_PORT=8071`) y los mismos
números en las direcciones del `.env` de cada API.

**`Cannot connect to the Docker daemon`.** Abre Docker Desktop y espera a que diga que está en
marcha.

**La API se detiene al arrancar y nombra una variable.** Falta esa variable en el `.env` de esa
API. Casi siempre es `JWT_ACCESS_SECRET`: repite su apartado del
[paso 3](#paso-3-prepáralo-y-arráncalo).

<!-- prometeo:end api,audit -->
<!-- prometeo:begin mobile -->

**`adb devices` no muestra el teléfono.** Prueba otro cable USB (uno de datos, no solo de carga) y
acepta el aviso en el teléfono.

**La app dice "You seem to be offline".** Comprueba que `pnpm dev` está en marcha y repite:

```sh
adb reverse tcp:3070 tcp:3070
```

**`SDK location not found`.** Falta `ANDROID_HOME`: revisa las variables de entorno del
[paso 1](#paso-1-instala-las-herramientas) y abre una terminal nueva.

**`A restricted method in java.lang.System`.** `JAVA_HOME` no apunta al JDK 17.

**La computadora se queda sin memoria al compilar.** Cierra el navegador y los programas pesados, y
vuelve a ejecutar `pnpm android`.

<!-- prometeo:end mobile -->

Cualquier otro error está en [troubleshooting.md](troubleshooting.md), con su causa y su solución.
