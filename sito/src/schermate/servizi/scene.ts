// Passaggi veri del programma, registrati nella sua demo con dati inventati.
// Nelle foto il nome e il marchio sono quelli di veloCCP e mancano le etichette «(demo)».
import type { ImageMetadata } from 'astro';
import f1 from './controlli-intero-1.webp';
import f2 from './controlli-intero-2.webp';
import f3 from './controlli-intero-3.webp';
import f4 from './controlli-intero-4.webp';
import f5 from './controlli-intero-5.webp';
import f6 from './controlli-intero-6.webp';
import f7 from './controlli-telefono-1.webp';
import f8 from './controlli-telefono-2.webp';
import f9 from './controlli-telefono-3.webp';
import f10 from './controlli-telefono-4.webp';
import f11 from './controlli-telefono-5.webp';
import f12 from './controlli-telefono-6.webp';
import f13 from './fuori-limite-intero-1.webp';
import f14 from './fuori-limite-intero-2.webp';
import f15 from './fuori-limite-intero-3.webp';
import f16 from './fuori-limite-intero-4.webp';
import f17 from './fuori-limite-intero-5.webp';
import f18 from './fuori-limite-intero-6.webp';
import f19 from './fuori-limite-telefono-1.webp';
import f20 from './fuori-limite-telefono-2.webp';
import f21 from './fuori-limite-telefono-3.webp';
import f22 from './fuori-limite-telefono-4.webp';
import f23 from './fuori-limite-telefono-5.webp';
import f24 from './fuori-limite-telefono-6.webp';
import f25 from './lotti-etichette-computer-1.webp';
import f26 from './lotti-etichette-computer-2.webp';
import f27 from './lotti-etichette-computer-3.webp';
import f28 from './lotti-etichette-computer-4.webp';
import f29 from './lotti-etichette-telefono-1.webp';
import f30 from './lotti-etichette-telefono-2.webp';
import f31 from './lotti-etichette-telefono-3.webp';
import f32 from './lotti-etichette-telefono-4.webp';
import f33 from './food-cost-computer-1.webp';
import f34 from './food-cost-computer-2.webp';
import f35 from './food-cost-computer-3.webp';
import f36 from './food-cost-computer-4.webp';
import f37 from './food-cost-telefono-1.webp';
import f38 from './food-cost-telefono-2.webp';
import f39 from './food-cost-telefono-3.webp';
import f40 from './food-cost-telefono-4.webp';
import f41 from './documenti-computer-1.webp';
import f42 from './documenti-computer-2.webp';
import f43 from './documenti-computer-3.webp';
import f44 from './documenti-computer-4.webp';
import f45 from './documenti-telefono-1.webp';
import f46 from './documenti-telefono-2.webp';
import f47 from './documenti-telefono-3.webp';
import f48 from './documenti-telefono-4.webp';
import f49 from './ispezione-computer-1.webp';
import f50 from './ispezione-computer-2.webp';
import f51 from './ispezione-computer-3.webp';
import f52 from './ispezione-computer-4.webp';
import f53 from './ispezione-telefono-1.webp';
import f54 from './ispezione-telefono-2.webp';
import f55 from './ispezione-telefono-3.webp';
import f56 from './ispezione-telefono-4.webp';

export interface Fotogramma {
  immagine: ImageMetadata;
  /** Posizione del cursore, in percentuale dell'immagine. */
  cursore: { x: number; y: number };
  /** Il clic arriva alla fine e porta al fotogramma dopo. */
  clic?: boolean;
  /** Millisecondi. */
  durata: number;
}

export interface Sequenza {
  larghezza: number;
  altezza: number;
  fotogrammi: Fotogramma[];
}

export const scene: Record<string, { computer?: Sequenza; telefono: Sequenza }> = {
  'controlli': {
    computer: {
      larghezza: 390,
      altezza: 780,
      fotogrammi: [
        { immagine: f1, cursore: { x: 38.3, y: 54.7 }, clic: true, durata: 1100 },
        { immagine: f2, cursore: { x: 33.6, y: 52.8 }, clic: true, durata: 1200 },
        { immagine: f3, cursore: { x: 60.7, y: 73.8 }, clic: true, durata: 1000 },
        { immagine: f4, cursore: { x: 60.7, y: 73.8 }, durata: 1200 },
        { immagine: f5, cursore: { x: 42.6, y: 74.9 }, clic: true, durata: 1000 },
        { immagine: f6, cursore: { x: 51.1, y: 22.1 }, durata: 1400 },
      ],
    },
    telefono: {
      larghezza: 390,
      altezza: 560,
      fotogrammi: [
        { immagine: f7, cursore: { x: 38.3, y: 65.5 }, clic: true, durata: 1100 },
        { immagine: f8, cursore: { x: 33.6, y: 46.8 }, clic: true, durata: 1200 },
        { immagine: f9, cursore: { x: 60.7, y: 81.4 }, clic: true, durata: 1000 },
        { immagine: f10, cursore: { x: 60.7, y: 81.4 }, durata: 1200 },
        { immagine: f11, cursore: { x: 42.6, y: 88.3 }, clic: true, durata: 1000 },
        { immagine: f12, cursore: { x: 51.1, y: 20.1 }, durata: 1400 },
      ],
    },
  },
  'fuori-limite': {
    computer: {
      larghezza: 390,
      altezza: 780,
      fotogrammi: [
        { immagine: f13, cursore: { x: 60.7, y: 57.4 }, clic: true, durata: 1000 },
        { immagine: f14, cursore: { x: 60.7, y: 57.4 }, durata: 1300 },
        { immagine: f15, cursore: { x: 47.2, y: 46.8 }, clic: true, durata: 1100 },
        { immagine: f16, cursore: { x: 42.6, y: 74.9 }, clic: true, durata: 1000 },
        { immagine: f17, cursore: { x: 26.3, y: 45.6 }, clic: true, durata: 1200 },
        { immagine: f18, cursore: { x: 42.6, y: 19.5 }, durata: 1500 },
      ],
    },
    telefono: {
      larghezza: 390,
      altezza: 560,
      fotogrammi: [
        { immagine: f19, cursore: { x: 60.7, y: 58.5 }, clic: true, durata: 1000 },
        { immagine: f20, cursore: { x: 60.7, y: 58.5 }, durata: 1300 },
        { immagine: f21, cursore: { x: 47.2, y: 54.5 }, clic: true, durata: 1100 },
        { immagine: f22, cursore: { x: 42.6, y: 91.8 }, clic: true, durata: 1000 },
        { immagine: f23, cursore: { x: 26.3, y: 52.8 }, clic: true, durata: 1200 },
        { immagine: f24, cursore: { x: 42.6, y: 16.4 }, durata: 1500 },
      ],
    },
  },
  'lotti-etichette': {
    computer: {
      larghezza: 1024,
      altezza: 640,
      fotogrammi: [
        { immagine: f25, cursore: { x: 45.9, y: 72.8 }, clic: true, durata: 1500 },
        { immagine: f26, cursore: { x: 39.6, y: 75.8 }, clic: true, durata: 1600 },
        { immagine: f27, cursore: { x: 40, y: 84.1 }, clic: true, durata: 1900 },
        { immagine: f28, cursore: { x: 47.5, y: 53.1 }, durata: 1800 },
      ],
    },
    telefono: {
      larghezza: 390,
      altezza: 560,
      fotogrammi: [
        { immagine: f29, cursore: { x: 42.6, y: 69.5 }, clic: true, durata: 1500 },
        { immagine: f30, cursore: { x: 29, y: 88.5 }, clic: true, durata: 1600 },
        { immagine: f31, cursore: { x: 29.9, y: 77.5 }, clic: true, durata: 1900 },
        { immagine: f32, cursore: { x: 46.7, y: 67.8 }, durata: 1800 },
      ],
    },
  },
  'food-cost': {
    computer: {
      larghezza: 1024,
      altezza: 640,
      fotogrammi: [
        { immagine: f33, cursore: { x: 45.9, y: 63.3 }, clic: true, durata: 1600 },
        { immagine: f34, cursore: { x: 85.4, y: 67.3 }, clic: true, durata: 1300 },
        { immagine: f35, cursore: { x: 90, y: 93.4 }, clic: true, durata: 1500 },
        { immagine: f36, cursore: { x: 45.9, y: 69.5 }, durata: 2200 },
      ],
    },
    telefono: {
      larghezza: 390,
      altezza: 560,
      fotogrammi: [
        { immagine: f37, cursore: { x: 42.6, y: 64.1 }, clic: true, durata: 1600 },
        { immagine: f38, cursore: { x: 42.6, y: 79.8 }, clic: true, durata: 1300 },
        { immagine: f39, cursore: { x: 62.7, y: 93.6 }, clic: true, durata: 1500 },
        { immagine: f40, cursore: { x: 42.6, y: 71.2 }, durata: 2200 },
      ],
    },
  },
  'documenti': {
    computer: {
      larghezza: 1024,
      altezza: 640,
      fotogrammi: [
        { immagine: f41, cursore: { x: 86.5, y: 55.5 }, durata: 1400 },
        { immagine: f42, cursore: { x: 51.8, y: 53.1 }, clic: true, durata: 1600 },
        { immagine: f43, cursore: { x: 41.9, y: 36.9 }, durata: 1500 },
        { immagine: f44, cursore: { x: 47.5, y: 66.9 }, durata: 1900 },
      ],
    },
    telefono: {
      larghezza: 390,
      altezza: 560,
      fotogrammi: [
        { immagine: f45, cursore: { x: 26.5, y: 87.3 }, durata: 1400 },
        { immagine: f46, cursore: { x: 55.6, y: 42.8 }, clic: true, durata: 1600 },
        { immagine: f47, cursore: { x: 32.2, y: 34.3 }, durata: 1500 },
        { immagine: f48, cursore: { x: 46.7, y: 72.9 }, durata: 1900 },
      ],
    },
  },
  'ispezione': {
    computer: {
      larghezza: 1024,
      altezza: 640,
      fotogrammi: [
        { immagine: f49, cursore: { x: 38.6, y: 51.6 }, durata: 1700 },
        { immagine: f50, cursore: { x: 81.3, y: 6.3 }, clic: true, durata: 1100 },
        { immagine: f51, cursore: { x: 45.9, y: 37.2 }, clic: true, durata: 1600 },
        { immagine: f52, cursore: { x: 49, y: 78.4 }, durata: 2200 },
      ],
    },
    telefono: {
      larghezza: 390,
      altezza: 560,
      fotogrammi: [
        { immagine: f53, cursore: { x: 23.5, y: 52.5 }, durata: 1700 },
        { immagine: f54, cursore: { x: 74.9, y: 6.4 }, clic: true, durata: 1100 },
        { immagine: f55, cursore: { x: 42.6, y: 30 }, clic: true, durata: 1600 },
        { immagine: f56, cursore: { x: 50.7, y: 85 }, durata: 2200 },
      ],
    },
  },
};
