import { FRASES_CARTILLA_MNREAD } from './agudezaVisual.js';

const PARES_VARIANTES = [
  // Texto 2
  [
    ['D V H Z O', 'El barco blanco salió temprano rumbo al puerto del norte.'],
    ['N C K P R', 'La maestra preparó los libros nuevos antes de abrir el aula para recibir a todos sus alumnos.'],
    ['S O H L D', 'Desde la cima de la colina se observaba todo el valle verde cubierto por la neblina matinal.'],
    ['F R N E Z', 'Los pescadores reparaban sus redes junto a la orilla mientras esperaban que subiera la marea.'],
    ['K P T C V', 'El reloj de la plaza marcaba las siete cuando el panadero sacó la primera bandeja del horno.'],
    ['H Z R D S', 'Durante el verano los niños corrían por el sendero del bosque buscando piedras brillantes en el río.'],
    ['O N C E K', 'La antigua biblioteca guardaba mapas dibujados a mano que mostraban rutas hacia islas lejanas.'],
    ['P L V T N', 'Al caer la tarde encendieron las luces del jardín y prepararon té caliente para los invitados.'],
  ],
  // Texto 3
  [
    ['Z R N D K', 'Mi hermana compró flores frescas en el mercado central.'],
    ['T H P C O', 'El tren cruzaba el puente de piedra cada mañana llevando pasajeros hacia las montañas nevadas.'],
    ['V D S R N', 'En el taller de carpintería el aroma de la madera recién cortada llenaba cada rincón del salón.'],
    ['C K L O H', 'Las aves migratorias descansaban sobre los árboles altos antes de continuar su largo viaje al sur.'],
    ['E N Z P F', 'El pintor mezclaba colores suaves en su paleta para retratar la luz dorada del atardecer.'],
    ['D R T K C', 'Todas las tardes caminaban juntos por la avenida principal conversando sobre sus próximos viajes.'],
    ['S H V N O', 'El pequeño observatorio permitía mirar los anillos de Saturno con gran claridad en noches despejadas.'],
    ['K F D R E', 'Guardamos las cartas antiguas dentro de una caja de madera tallada junto a las fotografías.'],
  ],
  // Texto 4
  [
    ['C O P V H', 'La lluvia limpia cayó sobre los tejados durante la noche.'],
    ['K D Z N T', 'El jardinero podó los rosales del patio y sembró semillas de girasol cerca del muro de ladrillo.'],
    ['R O C F K', 'Los músicos afinaron sus instrumentos en silencio minutos antes de que se abriera el telón rojo.'],
    ['N V H S D', 'El sendero de montaña subía entre pinos centenarios hasta llegar a un mirador frente al lago azul.'],
    ['P L E R O', 'Cada domingo la familia se reunía alrededor de la mesa para compartir recetas tradicionales.'],
    ['Z K C N V', 'El relojero revisaba con lupa cada engranaje diminuto para devolverle la precisión al reloj antiguo.'],
    ['D T R H P', 'Las olas rompían suavemente contra las rocas mientras las gaviotas volaban sobre la bahía tranquila.'],
    ['O S N C Z', 'Antes de salir revisó su mochila y comprobó que llevara la brújula y el cuaderno de notas.'],
  ],
  // Texto 5
  [
    ['N T K S R', 'El gato gris duerme tranquilo sobre el sillón de la sala.'],
    ['V O D P H', 'El arquitecto revisó los planos de la casa nueva para aprovechar mejor la luz natural del día.'],
    ['C Z N T K', 'Los excursionistas armaron su campamento junto al arroyo claro antes de que oscureciera el cielo.'],
    ['P R E O V', 'En la estación antigua los viajeros esperaban el último autobús mientras leían el periódico local.'],
    ['S D H C N', 'La alfarera moldeaba el barro húmedo con paciencia para crear jarrones de formas elegantes.'],
    ['K O P Z R', 'El faro iluminaba la costa rocosa cada noche guiando con seguridad a los barcos que regresaban.'],
    ['H N C D T', 'Las hojas secas cubrían los caminos del parque anunciando la llegada de los días más frescos.'],
    ['R V K P O', 'Después de terminar su tarea ordenó los lápices de colores y cerró el libro sobre el escritorio.'],
  ],
];

export const VARIANTES_CARTILLA_MNREAD = PARES_VARIANTES.map((pares) =>
  FRASES_CARTILLA_MNREAD.map((base, idx) => ({
    ...base,
    sloan: pares[idx][0],
    texto: pares[idx][1],
  }))
);
