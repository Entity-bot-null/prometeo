# Guía rápida

El camino corto para tener tu proyecto funcionando en tu computadora, en orden. Cada paso dice qué
hacer, el comando que hay que escribir y lo que deberías ver. Escribe los comandos en una terminal,
dentro de la carpeta del proyecto (en Windows, en **Git Bash**). Si algo no sale como dice el paso,
mira [Si algo falla](#si-algo-falla).

Para más detalle: la [guía paso a paso](step-by-step.es.md) recorre lo mismo con una comprobación
después de cada paso y sigue hasta producción, y el [manual](manual.es.md) explica cada comando.
<!-- prometeo:begin template -->

Estás leyendo la plantilla, así que esta guía muestra los pasos de todas las apps. Haz solo los de
lo que elijas en el menú ([Crea tu proyecto](#crea-tu-proyecto), paso 4): al crear el proyecto, la
guía se queda solo con los suyos.

<!-- prometeo:end template -->

## Prepara tu computadora

Una sola vez por computadora. Instala cada herramienta y comprueba que responde:

| Herramienta | Cómo instalarla                                                | Comprueba con    | Deberías ver                         |
| ----------- | -------------------------------------------------------------- | ---------------- | ------------------------------------ |
| Git         | git-scm.com (en Windows trae Git Bash)                         | `git --version`  | una versión, la que sea              |
| Node.js 24  | nodejs.org, la versión 24 LTS (o `nvm install 24`)             | `node --version` | `v24.15.0` o mayor                   |
| pnpm        | `corepack enable` (en Linux o macOS, quizá con `sudo` delante) | `pnpm --version` | un número de versión                 |
| GitHub CLI  | cli.github.com, y después `gh auth login` para iniciar sesión  | `gh auth status` | `Logged in to github.com`            |
| VS Code     | code.visualstudio.com (opcional, pero cómodo)                  | ábrelo           | te ofrece las extensiones del equipo |

Comprueba cada una en una terminal nueva después de instalarla.
<!-- prometeo:begin api,audit -->

**Docker**, para las bases de datos: instala Docker Desktop (Windows o macOS) o Docker Engine con
Compose (Linux). Comprueba con `docker compose version`: deberías ver `Docker Compose version v2…`.
Docker Desktop tiene que estar abierto cada vez que trabajes en el proyecto.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin mobile -->

**Para la app móvil**, en Android:

1. Instala **Android Studio** (developer.android.com/studio). Al abrirlo la primera vez, acepta la
   configuración estándar: instala el SDK de Android.
2. Instala el **JDK 17** (Temurin 17, de adoptium.net). Tiene que ser la versión 17.
3. Define dos variables de entorno: `ANDROID_HOME`, la carpeta del SDK (Windows
   `C:\Users\<tú>\AppData\Local\Android\Sdk`, macOS `~/Library/Android/sdk`, Linux
   `~/Android/Sdk`), y `JAVA_HOME`, la carpeta del JDK 17. Añade `$ANDROID_HOME/platform-tools` al
   `PATH` y abre una terminal nueva.
4. En tu teléfono Android, activa la depuración USB: **Ajustes → Acerca del teléfono**, toca siete
   veces **Número de compilación**; después **Ajustes → Sistema → Opciones de desarrollador →
   Depuración por USB** (en algunos teléfonos, Opciones de desarrollador está directamente en
   Ajustes).
5. Conecta el teléfono por USB y acepta en él el aviso "¿Permitir la depuración por USB?".

Comprueba con `adb devices`: deberías ver tu teléfono con la palabra `device` al lado; y
`java -version` debe decir `17`. Para usar un emulador en lugar del teléfono, o con más detalle:
[Android Studio, el SDK y un emulador](step-by-step.es.md#android-studio-el-sdk-y-un-emulador).

<!-- prometeo:end mobile -->
<!-- prometeo:begin template -->

## Crea tu proyecto

Una vez por proyecto. Al terminar tendrás tu propio repositorio, solo con lo que elegiste.

1. En GitHub, abre el repositorio de la plantilla y pulsa **Use this template → Create a new
   repository**. Ponle un nombre (por ejemplo `mi-app`), elige privado o público y pulsa **Create
   repository**.

2. Descárgalo a tu computadora y entra en su carpeta (cambia `TU_USUARIO` por tu usuario de
   GitHub):

   ```sh
   gh repo clone TU_USUARIO/mi-app
   cd mi-app
   ```

3. Instala sus dependencias:

   ```sh
   corepack enable
   pnpm install
   ```

   Deberías ver, al final, `Done in …`. La primera vez tarda unos minutos.

4. Elige qué tendrá tu proyecto:

   ```sh
   pnpm prometeo init
   ```

   Aparece un menú, `What will this project have?`, con cinco opciones. Muévete con las flechas,
   marca o desmarca con la **barra espaciadora** y confirma con **Enter** (**Esc** sale sin tocar
   nada). Marca según lo que quieras:

   | Quieres                                     | Marca                                          |
   | ------------------------------------------- | ---------------------------------------------- |
   | solo una app móvil                          | **Mobile app**                                 |
   | solo una app web                            | **Web app**                                    |
   | app móvil y web, con página de presentación | **Mobile app**, **Web app** y **Landing page** |
   | solo una página de presentación             | **Landing page**                               |
   | una app con su propio registro de auditoría | **Mobile app** o **Web app**, y **Audit Hub**  |
   | un portafolio personal                      | **Portfolio**, sola                            |

   Lo que necesita cada opción se añade sola: la app móvil trae la API y las páginas que exigen las
   tiendas (privacidad y borrado de cuenta), y la app web trae la API. La línea de debajo del menú
   te dice qué se queda.

5. Escribe el nombre del proyecto, en minúsculas y con guiones (por ejemplo `mi-app`), y pulsa
   **Enter**.

6. Lee el resumen de lo que va a borrar, escribe `y` y pulsa **Enter**.

   Deberías ver, tras uno o dos minutos (instala, regenera y formatea), la línea
   `The project is consistent.`

7. Guarda el resultado en tu repositorio:

   ```sh
   git add -A
   git commit -m "chore: shape the project"
   git push
   ```

   Deberías ver que el commit pasa sus comprobaciones automáticas y que `git push` termina sin
   errores.

<!-- prometeo:end template -->
<!-- prometeo:begin api,audit -->

## Configúralo

Una vez por proyecto y computadora. Los archivos `.env` se quedan en tu computadora: nunca se suben
a GitHub. Primero, la configuración general (los valores que trae sirven):

```sh
cp .env.example .env
```

Después, el archivo de cada API de tu proyecto, con un secreto propio para firmar las sesiones: el
comando `node -e …` escribe 64 letras y números al azar.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

**La API**: copia su archivo y crea su secreto.

```sh
cp apps/api/.env.example apps/api/.env
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Abre `apps/api/.env` y pega ese texto justo después de `JWT_ACCESS_SECRET=`, en la misma línea y sin
espacios.

<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

**Audit Hub**: lo mismo, con su archivo y otro secreto.

```sh
cp apps/audit-api/.env.example apps/audit-api/.env
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Abre `apps/audit-api/.env` y pega ese texto justo después de `JWT_ACCESS_SECRET=`, en la misma
línea y sin espacios.

<!-- prometeo:end audit -->
<!-- prometeo:begin mobile -->

**La app móvil**: copia su archivo, que ya apunta a la API de tu computadora.

```sh
cp apps/mobile/.env.example apps/mobile/.env
```

<!-- prometeo:end mobile -->
<!-- prometeo:begin api,audit -->

## Crea las bases de datos

Una vez por proyecto y computadora, con Docker Desktop abierto. Primero, arranca los servicios: la
base de datos, Redis y un buzón de correo de pruebas.

```sh
pnpm services:up
```

Deberías ver que cada contenedor termina en `Healthy`. Después, las tablas y las cuentas de prueba
de cada API de tu proyecto.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

**La API**:

```sh
pnpm db:migrate --app api
pnpm db:seed --app api
```

Deberías ver `Seeded:` con `admin admin@example.com` y `member member@example.com`. Sus contraseñas
son `admin-password` y `member-password`, y solo sirven en tu computadora.

<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

**Audit Hub**:

```sh
pnpm db:migrate --app audit-api
pnpm db:seed --app audit-api
```

Deberías ver `Seeded:` con cuatro cuentas, una por rol (`admin@example.com` / `admin-password` y
otras tres), y la clave de su segundo factor.

<!-- prometeo:end audit -->

## Arráncalo

Arranca todo lo que tiene tu proyecto con un solo comando, y deja esta terminal abierta:

```sh
pnpm dev
```

Deberías ver los mensajes de cada app y, debajo, un recuadro con sus direcciones. `Ctrl+C` lo
detiene todo. Abre cada dirección en el navegador; esto es lo que deberías ver:
<!-- prometeo:begin api -->

**La API**: `http://127.0.0.1:3070/api/docs` muestra su documentación. Los correos que envía (por
ejemplo, el de recuperar la contraseña) llegan al buzón de pruebas, `http://localhost:8070`: nada
sale de tu computadora.

<!-- prometeo:end api -->
<!-- prometeo:begin web -->

**La app web**: `http://localhost:5170/app/`. Inicia sesión con `member@example.com` /
`member-password`: deberías ver **Welcome, Member**. Con `admin@example.com` / `admin-password`
ves además **Users** e **Invitations**.

<!-- prometeo:end web -->
<!-- prometeo:begin landing -->

**La landing**: `http://localhost:4370`, y en español `http://localhost:4370/es/`.

<!-- prometeo:end landing -->
<!-- prometeo:begin audit -->

**Audit Hub**: el panel, `http://localhost:5171`. Inicia sesión con `admin@example.com` /
`admin-password`; el código de seis cifras te lo da `pnpm dev:totp`, en otra terminal. Para ver el
panel con datos, ejecuta una vez `pnpm dev:demo` en otra terminal mientras sigue `pnpm dev`.

<!-- prometeo:end audit -->
<!-- prometeo:begin site -->

**El portafolio**: `http://localhost:4371`, y en español `http://localhost:4371/es/`. Se recarga
solo cada vez que guardas un cambio.

<!-- prometeo:end site -->
<!-- prometeo:begin mobile -->

### La app móvil, en tu teléfono

Con `pnpm dev` en marcha y el teléfono conectado por USB, en una **segunda terminal**:

1. Deja que el teléfono llegue a la API de tu computadora (repítelo cada vez que conectes el
   teléfono):

   ```sh
   adb reverse tcp:3070 tcp:3070
   ```

2. Compila la app y ábrela en el teléfono:

   ```sh
   pnpm android
   ```

   La primera vez tarda entre 10 y 20 minutos y usa mucha memoria: cierra antes los programas
   pesados. Las siguientes veces no hace falta compilar.

3. Comprueba en el teléfono: se abre **Welcome** → toca **Get started** → inicia sesión con
   `member@example.com` / `member-password` → deberías ver **Hello, Member**.

Los días siguientes, en lugar de `pnpm android`: `adb reverse tcp:3070 tcp:3070`, después
`pnpm start`, y abre la app que ya está instalada en el teléfono. En un Mac, para iPhone:
`pnpm ios` en lugar de `pnpm android` (en el simulador de iOS no hace falta `adb reverse`).

<!-- prometeo:end mobile -->

## Comprueba que todo está bien

Una vez ahora, con `pnpm dev` detenido (`Ctrl+C`):

```sh
pnpm verify
```

Deberías ver que termina sin ningún error, tras varios minutos. Revisa el formato, el lint, los
tipos, los tests, la compilación y la seguridad: lo mismo que GitHub revisa en cada cambio. Si pasa
aquí, tu computadora está lista.

## Cada día

Para empezar, en la carpeta del proyecto:
<!-- prometeo:begin api,audit -->

Abre antes Docker Desktop y espera a que diga que está en marcha.

<!-- prometeo:end api,audit -->

```sh
pnpm dev
```

Para terminar, `Ctrl+C` en la terminal de `pnpm dev`.
<!-- prometeo:begin api,audit -->

Para apagar también las bases de datos: `pnpm db:down`. Los datos se conservan para el día
siguiente.

<!-- prometeo:end api,audit -->

Para guardar tus cambios: una rama, tus commits y un pull request a `main`, como explica
[De una rama a main](manual.es.md#de-una-rama-a-main).

## Hazlo tuyo

Todo lo que es propio de cada proyecto (el nombre, los textos, los correos, la marca) está marcado
como **REQUIERE CONFIGURACIÓN**. Este comando te dice dónde está cada cosa:

```sh
git grep -n "REQUIERE CONFIGURACIÓN"
```

Cambia cada una por lo de tu proyecto. Después, para publicarlo (GitHub, servidores, tiendas o tu
sitio), sigue la guía paso a paso desde
[Súbelo a GitHub](step-by-step.es.md#súbelo-a-github).

## Si algo falla

Lo más común, y qué hacer:

| Ves                                                             | Haz                                                                                          |
| --------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `pnpm: command not found`                                       | `corepack enable` otra vez (en Linux o macOS con `sudo`) y abre una terminal nueva           |
| `node` muestra una versión anterior a la 24                     | `nvm use 24` (o instala Node.js 24) y abre una terminal nueva                                |
| `pnpm prometeo` dice `the working tree has uncommitted changes` | guarda o descarta tus cambios (`git status` te dice cuáles) y vuelve a ejecutarlo            |
| `address already in use` al arrancar `pnpm dev`                 | otro programa usa ese puerto, a menudo otro proyecto de esta plantilla: detenlo con `Ctrl+C` |

Cualquier otro error está en [troubleshooting.md](troubleshooting.md), con su causa y su solución.
<!-- prometeo:begin api,audit -->

Con bases de datos:

| Ves                                                 | Haz                                                                                                                                                                                                                                                                                                          |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `port is already allocated` en `pnpm services:up`   | otro proyecto tiene sus bases de datos en marcha: en su carpeta, `pnpm db:down`. Para tener los dos a la vez, en el `.env` de la raíz pon otros puertos (`DB_PORT=5471`, `REDIS_PORT=6471`, `MAILPIT_SMTP_PORT=1071`, `MAILPIT_UI_PORT=8071`) y los mismos números en las direcciones del `.env` de cada API |
| `Cannot connect to the Docker daemon`               | abre Docker Desktop y espera a que diga que está en marcha                                                                                                                                                                                                                                                   |
| la API se detiene al arrancar y nombra una variable | falta esa variable en el `.env` de esa API; casi siempre es `JWT_ACCESS_SECRET` ([Configúralo](#configúralo))                                                                                                                                                                                                |

<!-- prometeo:end api,audit -->
<!-- prometeo:begin mobile -->

Con la app móvil:

| Ves                                             | Haz                                                                                 |
| ----------------------------------------------- | ----------------------------------------------------------------------------------- |
| `adb devices` no muestra el teléfono            | prueba otro cable USB (de datos, no solo de carga) y acepta el aviso en el teléfono |
| la app dice "You seem to be offline"            | `pnpm dev` en marcha, y otra vez `adb reverse tcp:3070 tcp:3070`                    |
| `SDK location not found`                        | falta `ANDROID_HOME`: defínela y abre una terminal nueva                            |
| `A restricted method in java.lang.System…`      | `JAVA_HOME` no apunta al JDK 17                                                     |
| la computadora se queda sin memoria al compilar | cierra el navegador y los programas pesados, y vuelve a ejecutar `pnpm android`     |

<!-- prometeo:end mobile -->
