// Todos los textos de la landing en español. REQUIERE CONFIGURACIÓN: los
// textos marcados abajo describen un producto de ejemplo (con cuentas,
// sesiones y su propia API); cámbialos por los del proyecto, aquí y en en.ts,
// en el mismo cambio. El resto (cabecera, pie, privacidad, borrado de la
// cuenta, página no encontrada) sirve para cualquier proyecto.
import { PRIVACY_EMAIL, SITE_NAME } from '../lib/site';
import type { Messages } from './messages';

export const es = {
  languageName: 'Español',
  skipToContent: 'Saltar al contenido',
  shareImageAlt: `${SITE_NAME}, junto a un esbozo de su primera pantalla.`,
  header: {
    navigation: 'Principal',
  },
  actions: {
    contact: 'Escríbenos',
    // prometeo:begin web
    openWeb: 'Empieza en el navegador',
    signIn: 'Iniciar sesión',
    // prometeo:end web
    // prometeo:begin mobile
    getApp: 'Descargar la aplicación',
    // prometeo:end mobile
  },
  // REQUIERE CONFIGURACIÓN: el nombre y la frase del producto en la primera pantalla.
  home: {
    title: 'Tu producto, a tu alcance',
    description:
      'Un producto con cuentas, sesiones seguras y su propia API, listo para sus primeros usuarios desde la primera versión.',
    heading: ['Tu producto,', 'a tu alcance.'],
    lead: 'Un producto con cuentas, sesiones seguras y su propia API, listo para sus primeros usuarios desde la primera versión.',
    // prometeo:begin web
    browser:
      'La aplicación en un navegador: su página de inicio da la bienvenida a quien inició sesión, con un enlace a la cuenta.',
    // prometeo:end web
    // prometeo:begin mobile
    phone:
      'La aplicación en un teléfono: su pantalla de inicio saluda a quien inició sesión, con un botón a la cuenta y sus ajustes.',
    // prometeo:end mobile
  },
  // prometeo:begin marketing
  // REQUIERE CONFIGURACIÓN: lo que hace el producto, una entrada por cada función.
  capabilities: {
    heading: 'Qué hace',
    items: [
      {
        name: 'Una cuenta en un minuto',
        description: 'Regístrate con tu correo y confírmalo con el enlace que te enviamos.',
      },
      {
        name: 'Con la sesión segura',
        description:
          'Tu sesión se renueva sola mientras la usas, y se cierra en todos los dispositivos cuando cambias la contraseña.',
      },
      {
        name: 'Tus datos, tu decisión',
        description: 'Borra tu cuenta cuando quieras, con todo lo que creaste en ella.',
      },
      {
        name: 'Para todas las manos',
        description:
          'Lectores de pantalla, texto grande y modo oscuro en todas las pantallas, con controles fáciles de pulsar.',
      },
      {
        name: 'Siempre al día',
        description: 'Las correcciones te llegan en cuanto salen, sin reinstalar nada.',
      },
      {
        name: 'Lista para equipos',
        description: 'Los administradores invitan a personas con un rol y ven quién tiene cuenta.',
      },
    ],
  },
  // REQUIERE CONFIGURACIÓN: los pasos para empezar a usar el producto.
  howItWorks: {
    heading: 'Cómo funciona',
    steps: [
      {
        name: 'Crea tu cuenta',
        description: 'Regístrate con tu correo o acepta la invitación de tu equipo.',
      },
      {
        name: 'Confirma tu dirección',
        description: 'Abre el enlace del correo que te enviamos, y ya estás dentro.',
      },
      {
        name: 'Sigue donde estés',
        description: 'Tu sesión sigue abierta hasta que la cierres.',
      },
    ],
  },
  // prometeo:end marketing
  getStarted: {
    heading: 'Empieza ya',
    // prometeo:begin web
    web: {
      heading: 'En el navegador',
      body: 'Nada que instalar: regístrate desde cualquier ordenador, tableta o teléfono.',
    },
    // prometeo:end web
    // prometeo:begin mobile
    mobile: {
      heading: 'En tu teléfono',
      body: 'Para iPhone y teléfonos Android.',
      soon: 'Pronto en el App Store y Google Play.',
      appStore: 'Descárgala en el App Store',
      googlePlay: 'Disponible en Google Play',
    },
    // prometeo:end mobile
  },
  // prometeo:begin marketing
  // REQUIERE CONFIGURACIÓN: el cierre, acorde con la acción principal de la página.
  callToAction: {
    heading: ['Llévalo', 'contigo.'],
    body: 'Crea tu cuenta y tendrás todo listo donde estés.',
  },
  // prometeo:end marketing
  footer: {
    product: 'Producto',
    privacy: 'Privacidad',
    // prometeo:begin api
    deleteAccount: 'Borrar tu cuenta',
    // prometeo:end api
    languages: 'Idiomas',
    rights: 'Todos los derechos reservados.',
    backToTop: 'Volver arriba',
  },
  notFound: {
    title: 'Página no encontrada',
    heading: ['Aquí no', 'hay nada.'],
    body: 'Puede que la dirección esté mal escrita o que la página se haya movido.',
    action: 'Ir a la página de inicio',
  },
  // prometeo:begin mobile
  openInApp: {
    title: 'Abre este enlace en la aplicación',
    heading: ['Ábrelo en', 'la aplicación.'],
    lead: `Este enlace es para ${SITE_NAME}: se abre en la aplicación, en el teléfono donde la tienes instalada.`,
    steps: [
      'En tu teléfono, con la aplicación instalada, vuelve a abrir el enlace del correo: la aplicación se abre en la pantalla correcta.',
      '¿Aún no tienes la aplicación? Instálala y abre otra vez el enlace del correo.',
      '¿Estás en un ordenador? Abre el correo en tu teléfono: el enlace solo funciona en la aplicación.',
    ],
    action: 'Ir a la página de inicio',
  },
  // prometeo:end mobile
  privacy: {
    title: 'Privacidad',
    description: `Qué recoge ${SITE_NAME}, para qué, dónde se guarda y cómo borrarlo.`,
    heading: 'Privacidad',
    templateNotice:
      'Esta página es una plantilla. Sus secciones siguen los datos que el producto maneja de verdad; el texto legal, los proveedores y los plazos de conservación los escribe el proyecto antes de publicarla.',
    sections: [
      {
        heading: 'Qué cubre',
        paragraphs: [
          `Esta página explica qué recoge ${SITE_NAME}, para qué, dónde se guarda y cómo borrarlo.`,
        ],
      },
      {
        heading: 'Lo que registra el servidor',
        paragraphs: [
          'El servidor que entrega estas páginas registra cada petición que recibe (la dirección de la que llega, la página pedida, la hora y el nombre del navegador), para que el servicio funcione y esté protegido. Lo hace funcionar nuestro proveedor de alojamiento.',
        ],
      },
      // prometeo:begin api
      {
        heading: 'Lo que nos das',
        paragraphs: [
          'Tu dirección de correo, tu nombre y tu contraseña al crear una cuenta. La contraseña solo se guarda como un hash de un solo sentido: nadie puede leerla.',
          'Lo que creas en la aplicación, y una dirección de correo nueva cuando pides cambiar la tuya.',
        ],
      },
      // prometeo:end api
      // prometeo:begin web
      {
        heading: 'Lo que envía tu navegador',
        paragraphs: [
          'Lo rápido que carga cada página (Web Vitals), con el tipo de página pero nunca su dirección ni nada sobre ti; y un identificador de petición aleatorio, para encontrar un fallo en los registros.',
        ],
      },
      {
        heading: 'Lo que se queda en tu navegador',
        paragraphs: [
          'Dos cookies mientras tienes la sesión abierta: una mantiene tu sesión, y ningún script de la página puede leerla; la otra solo indica que puede haber una sesión. Las dos se borran al cerrar sesión. Nada más se guarda en tu navegador.',
        ],
      },
      // prometeo:end web
      // prometeo:begin mobile
      {
        heading: 'Lo que la aplicación envía con cada petición',
        paragraphs: [
          'La plataforma de tu teléfono y la versión y compilación de la aplicación, para que el servicio pueda pedir a una versión antigua que se actualice; y un identificador de petición aleatorio, para encontrar un fallo en los registros.',
        ],
      },
      {
        heading: 'Lo que se queda en tu teléfono',
        paragraphs: [
          'La clave que mantiene tu sesión abierta, en el almacenamiento seguro del teléfono (el llavero de iOS o el Keystore de Android), que se borra al cerrar sesión.',
          'Tus ajustes: el tema, si ya viste la introducción y tu decisión sobre la analítica de uso.',
        ],
      },
      // prometeo:end mobile
      // prometeo:begin api
      {
        heading: 'Informes de errores',
        paragraphs: [
          'Cuando los informes de errores están activados, llevan un identificador anónimo, tu dispositivo o navegador y su sistema, y lo que llevó al error: nunca tu correo, tu nombre ni lo que escribiste.',
        ],
      },
      // prometeo:end api
      // prometeo:begin mobile
      {
        heading: 'Analítica de uso',
        paragraphs: [
          'La aplicación solo envía analítica de uso después de que la aceptes en Ajustes, y puedes retirarla cuando quieras.',
        ],
      },
      // prometeo:end mobile
      // prometeo:begin api
      {
        heading: 'Correos',
        paragraphs: [
          'Solo te escribimos sobre tu cuenta: enlaces para confirmar tu dirección o elegir una contraseña nueva, invitaciones y avisos cuando cambian tu contraseña o tu dirección o se borra tu cuenta.',
        ],
      },
      {
        heading: 'Quién más los trata',
        paragraphs: [
          'Los proveedores que hacen funcionar el servicio por nosotros: alojamiento, envío de correo y, si está activado, los informes de errores. Solo tratan los datos para prestar el servicio.',
        ],
      },
      {
        heading: 'Cuánto tiempo los guardamos',
        paragraphs: [
          'Tu cuenta y lo que creaste, hasta que los borres. Las sesiones, hasta que caducan. Los registros de los correos que te enviamos guardan una forma codificada de la dirección, nunca la dirección, durante 30 días.',
          'Las copias de seguridad de la base de datos guardan una copia hasta que rotan; después no queda nada de una cuenta borrada.',
        ],
      },
      // prometeo:end api
      {
        heading: 'Tus opciones',
        paragraphs: [
          // prometeo:begin api
          'Puedes cambiar tu correo y tu contraseña cuando quieras, y borrar tu cuenta y todo lo que contiene, por tu cuenta o por correo.',
          // prometeo:end api
          `Preguntas sobre tus datos: ${PRIVACY_EMAIL}.`,
        ],
      },
    ],
  },
  // prometeo:begin api
  deleteAccount: {
    title: 'Borrar tu cuenta',
    description: `Cómo borrar tu cuenta de ${SITE_NAME} y todo lo que contiene, por tu cuenta o por correo.`,
    heading: 'Borrar tu cuenta',
    lead: 'Puedes borrar tu cuenta cuando quieras. Se borra para siempre, con todo lo que creaste en ella.',
    byEmail: {
      heading: 'Por correo',
      body: `Si no puedes iniciar sesión, escribe a ${PRIVACY_EMAIL} desde la dirección de tu cuenta. Te respondemos para confirmar que la petición es tuya y después borramos la cuenta.`,
      subject: 'Borrar mi cuenta',
    },
    deleted: {
      heading: 'Qué se borra',
      paragraphs: [
        'Tu perfil (correo, nombre y contraseña), lo que creaste en la aplicación, tus sesiones y los enlaces pendientes.',
        'Al terminar, enviamos un aviso a tu dirección.',
      ],
    },
    kept: {
      heading: 'Qué se guarda, y cuánto tiempo',
      paragraphs: [
        'Las copias de seguridad de la base de datos guardan una copia hasta que rotan; después no queda nada de la cuenta.',
        'Los registros de los correos que te enviamos guardan una forma codificada de la dirección, nunca la dirección, durante 30 días.',
      ],
    },
  },
  // prometeo:end api
  // prometeo:begin mobile
  deleteInApp: {
    heading: 'Desde la aplicación',
    steps: [
      'Abre la aplicación e inicia sesión.',
      'Ve a Ajustes y después a Borrar la cuenta.',
      'Escribe tu contraseña y confirma. La cuenta se borra al momento, y se cierra la sesión en todos los dispositivos.',
    ],
  },
  // prometeo:end mobile
  // prometeo:begin web
  deleteOnWeb: {
    heading: 'En la web',
    steps: [
      `Abre ${SITE_NAME} en la web e inicia sesión.`,
      'Ve a Cuenta y después a Borrar tu cuenta.',
      'Escribe tu contraseña y confirma. La cuenta se borra al momento, y se cierra la sesión en todos los dispositivos.',
    ],
  },
  // prometeo:end web
} as const satisfies Messages;
