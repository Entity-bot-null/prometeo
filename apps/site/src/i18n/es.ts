// Todos los textos del sitio en español. REQUIERE CONFIGURACIÓN: los datos de
// abajo describen a una persona de ejemplo (src/lib/site.ts, SAMPLE);
// cámbialos por los de la persona del sitio, aquí y en en.ts, en el mismo
// cambio.
import type { Messages } from './messages';

export const es = {
  languageName: 'Español',
  skipToContent: 'Saltar al contenido',
  role: 'Diseñadora y desarrolladora front-end',
  description:
    'Diseñadora y desarrolladora front-end independiente en Valencia: identidades, webs y productos para estudios pequeños, archivos y cooperativas.',
  shareImageAlt: 'El nombre de la persona del sitio, en grande sobre un fondo grafito.',
  nav: {
    label: 'Principal',
    work: 'Trabajo',
    about: 'Sobre mí',
    contact: 'Contacto',
    otherLanguage: 'Leer esta página en español',
  },
  hero: {
    sentence:
      'Diseño y construyo identidades, webs y productos para equipos pequeños que cuidan el oficio.',
    action: 'Ver el trabajo',
  },
  work: {
    heading: 'Trabajo elegido',
    viewProject: 'Ver el proyecto',
    allWork: 'Todos los proyectos',
    indexTitle: 'Trabajo',
    indexLead:
      'Todos los proyectos, del más reciente al más antiguo: para qué eran, qué hice y qué salió de ellos.',
    year: 'Año',
    discipline: 'Disciplina',
    links: 'Enlaces',
    next: 'Siguiente proyecto',
  },
  about: {
    heading: 'Sobre mí',
    facts: [
      { label: 'Vivo en', value: 'Valencia, España' },
      { label: 'Trabajo desde', value: '2014' },
      { label: 'Disponible', value: 'Desde marzo de 2027' },
    ],
    paragraph:
      'Trabajo con equipos pequeños que cuidan el oficio: estudios, archivos, cooperativas y algún festival. Llevo cada proyecto desde el primer boceto hasta el código que lo publica, para que la idea sobreviva al traspaso. Antes de ir por mi cuenta dirigí el diseño de un estudio durante cuatro años y di clases de diseño de interacción durante seis.',
    records: [
      {
        heading: 'Experiencia',
        lines: [
          { name: 'Estudio propio', when: '2022–hoy' },
          { name: 'Directora de diseño, Studio Norte', when: '2018–2022' },
          { name: 'Diseñadora, Faro Digital', when: '2014–2018' },
          { name: 'Profesora de diseño de interacción', when: '2016–2022' },
        ],
      },
      {
        heading: 'Formación',
        lines: [
          { name: 'Máster en Diseño de Interacción', when: '2014' },
          { name: 'Grado en Diseño Gráfico', when: '2012' },
          { name: 'Curso de diseño de tipos', when: '2011' },
        ],
      },
    ],
  },
  services: {
    heading: 'Servicios',
    lead: 'Cada proyecto empieza con una llamada y un plan escrito: qué hacemos, en qué orden y cuándo podrás usarlo.',
    items: [
      {
        name: 'Identidad de marca',
        parts: [
          { name: 'Nombre, logotipo y símbolo', detail: '3 semanas' },
          { name: 'Sistema de tipografía y color', detail: '1 semana' },
          { name: 'Manual y plantillas', detail: '2 semanas' },
        ],
      },
      {
        name: 'Webs',
        parts: [
          { name: 'Estructura y textos', detail: '1 semana' },
          { name: 'Diseño de cada página', detail: '2 semanas' },
          { name: 'Construcción estática, accesible y rápida', detail: '2 semanas' },
        ],
      },
      {
        name: 'Diseño de producto',
        parts: [
          { name: 'Investigación con quienes lo usan', detail: '2 semanas' },
          { name: 'Flujos e interfaz', detail: '3 semanas' },
          { name: 'Prototipo para probar', detail: '1 semana' },
        ],
      },
      {
        name: 'Dirección de arte',
        parts: [
          { name: 'Concepto de campaña', detail: '1 semana' },
          { name: 'Encargos de fotografía e ilustración', detail: '1 semana' },
          { name: 'Seguimiento de producción', detail: 'Según haga falta' },
        ],
      },
    ],
  },
  contact: {
    heading: 'Contacto',
    rows: ['Valencia, España', 'De lunes a viernes, de 9 a 17 CET', 'Respondo en dos días'],
    greeting: 'Escribe',
    action: 'Escríbeme un correo',
    subject: 'Un proyecto',
  },
  footer: {
    invitation: ['Cuéntame', 'tu idea'],
    action: 'Escríbeme',
    elsewhere: 'En otros sitios',
    rights: 'Todos los derechos reservados.',
  },
  notFound: {
    title: 'Página no encontrada',
    heading: 'Aquí no',
    body: 'Esta dirección no lleva a ninguna parte. El trabajo sigue donde estaba.',
    action: 'Volver al inicio',
  },
} as const satisfies Messages;
