// ============================================================
//  DATOS DEL BLOG — editar solo este archivo.
//  Todo lo de abajo son VIAJES DE EJEMPLO (inventados) para la demo.
//  status: 'visited' (ya fue) | 'wish' (por visitar)
//  iso: código del país (3 letras) para colorearlo en el mapa
//  photos: ['photos/lisboa1.jpg', ...] (opcional; si no hay, se usa un degradado)
// ============================================================
export const BLOG = {
  title: 'Diario de viaje',
  subtitle: 'Cuaderno de una viajera',
  author: 'Dayanara',
  instagram: '@tu_usuario',
  demo: true
};

export const TRIPS = [
  { id: 'lisboa', iso: 'PRT', status: 'visited', name: 'Lisboa', country: 'Portugal', cc: '🇵🇹', continent: 'Europa', lat: 38.72, lon: -9.14,
    start: '2022-03-10', days: 5, rating: 4.5, season: 'Primavera', withWho: 'En pareja', emoji: '🚋', hue: 28,
    tags: ['ciudad', 'gastronomía', 'fin de semana largo'],
    summary: 'Cinco días subiendo y bajando cuestas en tranvía, con pastelitos en cada esquina y atardeceres desde los miradores.',
    highlights: ['Tranvía 28 a primera hora, sin colas', 'Atardecer en un mirador del barrio alto', 'Excursión de un día a un pueblo de palacios'],
    food: ['Pastelitos de nata recién hechos', 'Bacalao en todas sus versiones', 'Sardinas a la parrilla'],
    tips: ['Calzado cómodo: las cuestas son de verdad', 'Reservar la cena con fados con antelación'],
    budget: { aloj: 260, comida: 180, transp: 90, activ: 90 } },

  { id: 'estambul', iso: 'TUR', status: 'visited', name: 'Estambul', country: 'Turquía', cc: '🇹🇷', continent: 'Asia', lat: 41.01, lon: 28.98,
    start: '2022-09-14', days: 6, rating: 4.7, season: 'Otoño', withWho: 'Con amigas', emoji: '🕌', hue: 12,
    tags: ['ciudad', 'historia', 'mercados'],
    summary: 'Una ciudad entre dos continentes: mezquitas enormes, bazares, ferris al atardecer y té a todas horas.',
    highlights: ['Ferri por el Bósforo al caer la tarde', 'Perderse en el bazar sin plan', 'Desayuno turco largo, de los de dos horas'],
    food: ['Desayuno turco completo', 'Pescado en el puente', 'Baklava y té'],
    tips: ['Regatear con una sonrisa', 'La tarjeta de transporte compensa desde el día 2'],
    budget: { aloj: 300, comida: 140, transp: 160, activ: 110 } },

  { id: 'marrakech', iso: 'MAR', status: 'visited', name: 'Marrakech', country: 'Marruecos', cc: '🇲🇦', continent: 'África', lat: 31.63, lon: -7.99,
    start: '2023-02-03', days: 4, rating: 4.0, season: 'Invierno', withWho: 'Con amigas', emoji: '🐪', hue: 20,
    tags: ['ciudad', 'mercados', 'escapada'],
    summary: 'Zocos, colores y olor a especias. Intenso, ruidoso y muy fotogénico; mejor con el ritmo bajo.',
    highlights: ['Plaza principal al anochecer', 'Riad con terraza para el desayuno', 'Día de campo hacia las montañas'],
    food: ['Tajine de cordero y ciruelas', 'Zumo de naranja en la plaza', 'Té de menta infinito'],
    tips: ['Acordar el precio antes de subir a un taxi', 'Llevar efectivo pequeño'],
    budget: { aloj: 190, comida: 90, transp: 80, activ: 70 } },

  { id: 'tokio', iso: 'JPN', status: 'visited', name: 'Tokio', country: 'Japón', cc: '🇯🇵', continent: 'Asia', lat: 35.68, lon: 139.69,
    start: '2023-04-01', days: 9, rating: 5, season: 'Primavera', withWho: 'En solitario', emoji: '🌸', hue: 335,
    tags: ['ciudad', 'gastronomía', 'cerezos'],
    summary: 'Nueve días en plena floración: trenes puntuales, barrios que parecen otros planetas y comida buenísima en cualquier parte.',
    highlights: ['Cerezos en flor en un parque al amanecer', 'Cruce más famoso del mundo, de noche', 'Barrio de librerías y cafés pequeños'],
    food: ['Ramen de barra en una esquina', 'Sushi de cinta sin turistas', 'Dulces de temporada de cerezo'],
    tips: ['Tarjeta recargable de transporte desde el aeropuerto', 'Llevar bolsa para la basura: casi no hay papeleras'],
    budget: { aloj: 780, comida: 420, transp: 200, activ: 240 } },

  { id: 'kioto', iso: 'JPN', status: 'visited', name: 'Kioto', country: 'Japón', cc: '🇯🇵', continent: 'Asia', lat: 35.01, lon: 135.77,
    start: '2023-04-10', days: 5, rating: 4.9, season: 'Primavera', withWho: 'En solitario', emoji: '⛩️', hue: 4,
    tags: ['templos', 'naturaleza', 'cerezos'],
    summary: 'Templos, bosques de bambú y calles de madera. Madrugar es la clave para tenerlo casi vacío.',
    highlights: ['Pasarelas de templos a las 7 de la mañana', 'Paseo del filósofo entre cerezos', 'Ceremonia del té'],
    food: ['Menú de temporada en una casa de té', 'Tofu artesano', 'Helado de té verde'],
    tips: ['Alquilar bici para los barrios del norte', 'Evitar el fin de semana en los templos famosos'],
    budget: { aloj: 420, comida: 210, transp: 110, activ: 130 } },

  { id: 'chiangmai', iso: 'THA', status: 'visited', name: 'Chiang Mai', country: 'Tailandia', cc: '🇹🇭', continent: 'Asia', lat: 18.79, lon: 98.98,
    start: '2023-11-05', days: 12, rating: 4.4, season: 'Otoño', withWho: 'En pareja', emoji: '🐘', hue: 140,
    tags: ['naturaleza', 'mercados', 'viaje largo'],
    summary: 'Doce días lentos: mercados nocturnos, templos entre montañas y un santuario de elefantes ético.',
    highlights: ['Festival de farolillos en el cielo', 'Día en un santuario ético de elefantes', 'Clase de cocina tailandesa'],
    food: ['Khao soi, el plato del norte', 'Mercado nocturno de comida callejera', 'Mango con arroz glutinoso'],
    tips: ['Comprobar que el santuario no ofrezca paseos', 'Llevar chubasquero ligero'],
    budget: { aloj: 360, comida: 220, transp: 170, activ: 200 } },

  { id: 'reikiavik', iso: 'ISL', status: 'visited', name: 'Reikiavik', country: 'Islandia', cc: '🇮🇸', continent: 'Europa', lat: 64.15, lon: -21.94,
    start: '2024-02-16', days: 7, rating: 4.6, season: 'Invierno', withWho: 'Con amigas', emoji: '🌌', hue: 200,
    tags: ['naturaleza', 'aurora', 'road trip'],
    summary: 'Cascadas heladas, aguas termales y una noche de aurora que valió todo el frío. Carretera con paciencia.',
    highlights: ['Aurora boreal en la segunda noche', 'Baño termal bajo la nieve', 'Cascada congelada al amanecer'],
    food: ['Sopa de cordero', 'Perritos calientes locales', 'Pan de centeno cocido bajo tierra'],
    tips: ['Mirar el parte de carreteras cada mañana', 'Capas térmicas, no abrigos gordos'],
    budget: { aloj: 620, comida: 360, transp: 520, activ: 240 } },

  { id: 'cdmx', iso: 'MEX', status: 'visited', name: 'Ciudad de México', country: 'México', cc: '🇲🇽', continent: 'América', lat: 19.43, lon: -99.13,
    start: '2024-06-20', days: 8, rating: 4.8, season: 'Verano', withWho: 'En solitario', emoji: '🌮', hue: 100,
    tags: ['ciudad', 'gastronomía', 'arte'],
    summary: 'Museos, murales y tacos a cualquier hora. Una ciudad enorme que se disfruta barrio a barrio.',
    highlights: ['Museos y casas de artistas', 'Canales y jardines flotantes', 'Pirámides al amanecer a las afueras'],
    food: ['Tacos al pastor de puesto', 'Tamales para el desayuno', 'Mezcal con calma'],
    tips: ['Aclimatarse a la altura los primeros días', 'Pedir coche por aplicación de noche'],
    budget: { aloj: 340, comida: 190, transp: 70, activ: 120 } },

  { id: 'cusco', iso: 'PER', status: 'visited', name: 'Cusco', country: 'Perú', cc: '🇵🇪', continent: 'América', lat: -13.53, lon: -71.97,
    start: '2025-05-12', days: 10, rating: 4.9, season: 'Primavera', withWho: 'Con amigas', emoji: '🏔️', hue: 50,
    tags: ['senderismo', 'historia', 'altura'],
    summary: 'Diez días entre ruinas y montañas. La altura manda: ritmo lento, mate de coca y mucha agua.',
    highlights: ['Ciudadela al amanecer sin multitudes', 'Valle sagrado en bici', 'Montaña de colores, madrugando mucho'],
    food: ['Cuy para curiosos', 'Quinoa en todas sus formas', 'Mate de coca a todas horas'],
    tips: ['Dos días de aclimatación antes de caminar', 'Reservar las entradas con semanas de antelación'],
    budget: { aloj: 380, comida: 210, transp: 190, activ: 330 } },

  { id: 'ciudaddelcabo', iso: 'ZAF', status: 'visited', name: 'Ciudad del Cabo', country: 'Sudáfrica', cc: '🇿🇦', continent: 'África', lat: -33.92, lon: 18.42,
    start: '2025-10-04', days: 9, rating: 4.7, season: 'Primavera', withWho: 'En pareja', emoji: '🐧', hue: 190,
    tags: ['naturaleza', 'costa', 'vino'],
    summary: 'Montaña plana sobre el océano, pingüinos en la playa y bodegas a una hora de la ciudad.',
    highlights: ['Subida a la montaña de la mesa', 'Pingüinos en una playa de rocas', 'Ruta costera hacia el cabo'],
    food: ['Barbacoa local de fin de semana', 'Vinos de las bodegas cercanas', 'Pescado fresco en el puerto'],
    tips: ['Coche de alquiler para las rutas costeras', 'Comprobar el viento antes de subir al teleférico'],
    budget: { aloj: 480, comida: 230, transp: 260, activ: 210 } },

  // ---------- Por visitar ----------
  { id: 'queenstown', iso: 'NZL', status: 'wish', name: 'Queenstown', country: 'Nueva Zelanda', cc: '🇳🇿', continent: 'Oceanía', lat: -45.03, lon: 168.66,
    emoji: '🏞️', hue: 170, why: 'Lagos, montañas y rutas de varios días. El viaje largo que siempre deja para «algún día».', whenIdea: '2027', budgetEst: 3200 },
  { id: 'petra', iso: 'JOR', status: 'wish', name: 'Petra', country: 'Jordania', cc: '🇯🇴', continent: 'Asia', lat: 30.33, lon: 35.44,
    emoji: '🏜️', hue: 24, why: 'Ciudad tallada en la roca y noche en el desierto bajo las estrellas.', whenIdea: '2026', budgetEst: 1400 },
  { id: 'elchalten', iso: 'ARG', status: 'wish', name: 'El Chaltén', country: 'Argentina', cc: '🇦🇷', continent: 'América', lat: -49.33, lon: -72.89,
    emoji: '🥾', hue: 205, why: 'Capital del senderismo patagónico: picos afilados y glaciares.', whenIdea: '2027', budgetEst: 2300 },
  { id: 'santorini', iso: 'GRC', status: 'wish', name: 'Santorini', country: 'Grecia', cc: '🇬🇷', continent: 'Europa', lat: 36.39, lon: 25.46,
    emoji: '🏝️', hue: 215, why: 'Casas blancas sobre el acantilado y atardeceres de postal, fuera de temporada alta.', whenIdea: '2026', budgetEst: 1100 }
];

export const BUDGET_LABELS = { aloj: 'Alojamiento', comida: 'Comida', transp: 'Transporte', activ: 'Actividades' };
export const BUDGET_COLORS = { aloj: '#6fb4ff', comida: '#ffc36b', transp: '#9be3b0', activ: '#f59ac4' };
