/**
 * Diciture dell'etichetta UE nelle lingue di F-311, copiate dalle versioni linguistiche ufficiali
 * del Reg. (UE) n. 1169/2011 (testo consolidato 01.01.2018, con rettifiche): art. 18 par. 1
 * («ingredienti»), All. X (date), All. XV e art. 30–32 (dichiarazione nutrizionale), All. II
 * (allergeni: nomi e parole del testo dei punti 1 e 8). Testi di legge, non traduzioni del software.
 * Eccezioni dichiarate: `contiene` e `puoContenere` sono formule d'uso comune (il regolamento
 * non le fissa), da verificare; le parole per riconoscere gli allergeni sono inizi di parola
 * presi dai testi dell'All. II.
 * Fonte: docs/ricerche/F-311-etichette-multilingua.md
 */
import type { CodiceAllergene } from './allergeni-ue.js';
import type { CodiceNutriente } from './nutrienti-ue.js';
import type { ParoleAllergene } from './parole-allergeni.js';
import { PAROLE_ALLERGENI } from './parole-allergeni.js';

export interface DicitureLingua {
  /** Codice BCP 47 per maiuscole/minuscole e attributo `lang`. */
  locale: string;
  /** Art. 18 par. 1, come intestazione dell'elenco. */
  ingredienti: string;
  /** All. X p. 1 a) e 2 a). */
  date: { tmc: string; tmcMese: string; scadenza: string };
  /** Titolo della dichiarazione (capo IV sez. 3) ed espressione per 100 g o 100 ml (art. 32). */
  nutrizione: string;
  per100g: string;
  per100ml: string;
  /** Righe della tabella, con «di cui» dove l'All. XV lo prevede. */
  nutrienti: Readonly<Record<CodiceNutriente, string>>;
  separatoreDecimale: ',' | '.';
  /** Formule d'uso comune, non fissate dal regolamento: da verificare. */
  contiene: string;
  puoContenere: string;
  allergeni: Readonly<Record<CodiceAllergene, ParoleAllergene>>;
}

export const FONTE_DICITURE =
  'Reg. (UE) n. 1169/2011 (versioni linguistiche ufficiali), art. 18, 30–32, All. II, X, XV';

const IT: DicitureLingua = {
  locale: 'it',
  ingredienti: 'Ingredienti:',
  date: {
    tmc: 'Da consumarsi preferibilmente entro il',
    tmcMese: 'Da consumarsi preferibilmente entro fine',
    scadenza: 'Da consumare entro il',
  },
  nutrizione: 'Dichiarazione nutrizionale',
  per100g: 'per 100 g',
  per100ml: 'per 100 ml',
  nutrienti: {
    energia_kj: 'Energia',
    energia_kcal: 'Energia',
    grassi: 'Grassi',
    grassi_saturi: 'di cui acidi grassi saturi',
    grassi_monoinsaturi: 'di cui acidi grassi monoinsaturi',
    grassi_polinsaturi: 'di cui acidi grassi polinsaturi',
    carboidrati: 'Carboidrati',
    zuccheri: 'di cui zuccheri',
    polioli: 'di cui polioli',
    amido: 'di cui amido',
    fibre: 'Fibre',
    proteine: 'Proteine',
    sale: 'Sale',
  },
  separatoreDecimale: ',',
  contiene: 'Contiene',
  puoContenere: 'Può contenere',
  allergeni: PAROLE_ALLERGENI,
};

const EN: DicitureLingua = {
  locale: 'en',
  ingredienti: 'Ingredients:',
  date: { tmc: 'Best before', tmcMese: 'Best before end', scadenza: 'Use by' },
  nutrizione: 'Nutrition declaration',
  per100g: 'per 100 g',
  per100ml: 'per 100 ml',
  nutrienti: {
    energia_kj: 'Energy',
    energia_kcal: 'Energy',
    grassi: 'Fat',
    grassi_saturi: 'of which saturates',
    grassi_monoinsaturi: 'of which mono-unsaturates',
    grassi_polinsaturi: 'of which polyunsaturates',
    carboidrati: 'Carbohydrate',
    zuccheri: 'of which sugars',
    polioli: 'of which polyols',
    amido: 'of which starch',
    fibre: 'Fibre',
    proteine: 'Protein',
    sale: 'Salt',
  },
  separatoreDecimale: '.',
  contiene: 'Contains',
  puoContenere: 'May contain',
  allergeni: {
    glutine: {
      breve: 'gluten',
      parole: ['wheat', 'spelt', 'khorasan', 'rye', 'barley', 'oat', 'gluten'],
    },
    crostacei: { breve: 'crustaceans', parole: ['crustacean'] },
    uova: { breve: 'eggs', parole: ['egg'] },
    pesce: { breve: 'fish', parole: ['fish'] },
    arachidi: { breve: 'peanuts', parole: ['peanut'] },
    soia: { breve: 'soybeans', parole: ['soy'] },
    latte: { breve: 'milk', parole: ['milk'] },
    frutta_guscio: {
      breve: 'nuts',
      parole: [
        'almond',
        'hazelnut',
        'walnut',
        'cashew',
        'pecan',
        'brazil nut',
        'pistachio',
        'macadamia',
        'queensland',
      ],
    },
    sedano: { breve: 'celery', parole: ['celery'] },
    senape: { breve: 'mustard', parole: ['mustard'] },
    sesamo: { breve: 'sesame', parole: ['sesame'] },
    solfiti: { breve: 'sulphites', parole: ['sulphite', 'sulphur dioxide'] },
    lupini: { breve: 'lupin', parole: ['lupin'] },
    molluschi: { breve: 'molluscs', parole: ['mollusc'] },
  },
};

const DE: DicitureLingua = {
  locale: 'de',
  ingredienti: 'Zutaten:',
  date: {
    tmc: 'Mindestens haltbar bis',
    tmcMese: 'Mindestens haltbar bis Ende',
    scadenza: 'Zu verbrauchen bis',
  },
  nutrizione: 'Nährwertdeklaration',
  per100g: 'je 100 g',
  per100ml: 'je 100 ml',
  nutrienti: {
    energia_kj: 'Energie',
    energia_kcal: 'Energie',
    grassi: 'Fett',
    grassi_saturi: 'davon gesättigte Fettsäuren',
    grassi_monoinsaturi: 'davon einfach ungesättigte Fettsäuren',
    grassi_polinsaturi: 'davon mehrfach ungesättigte Fettsäuren',
    carboidrati: 'Kohlenhydrate',
    zuccheri: 'davon Zucker',
    polioli: 'davon mehrwertige Alkohole',
    amido: 'davon Stärke',
    fibre: 'Ballaststoffe',
    proteine: 'Eiweiß',
    sale: 'Salz',
  },
  separatoreDecimale: ',',
  contiene: 'Enthält',
  puoContenere: 'Kann enthalten',
  allergeni: {
    glutine: {
      breve: 'Gluten',
      parole: ['weizen', 'dinkel', 'khorasan', 'roggen', 'gerste', 'hafer', 'gluten'],
    },
    crostacei: { breve: 'Krebstiere', parole: ['krebstier'] },
    uova: { breve: 'Eier', parole: ['eier'] },
    pesce: { breve: 'Fische', parole: ['fisch'] },
    arachidi: { breve: 'Erdnüsse', parole: ['erdnuss', 'erdnüss'] },
    soia: { breve: 'Sojabohnen', parole: ['soja'] },
    latte: { breve: 'Milch', parole: ['milch'] },
    frutta_guscio: {
      breve: 'Schalenfrüchte',
      parole: [
        'mandel',
        'haselnuss',
        'haselnüss',
        'walnuss',
        'walnüss',
        'kaschu',
        'pecan',
        'paranuss',
        'paranüss',
        'pistazie',
        'macadamia',
        'queensland',
        'schalenfrücht',
      ],
    },
    sedano: { breve: 'Sellerie', parole: ['sellerie'] },
    senape: { breve: 'Senf', parole: ['senf'] },
    sesamo: { breve: 'Sesamsamen', parole: ['sesam'] },
    solfiti: { breve: 'Sulphite', parole: ['sulphit', 'schwefeldioxid'] },
    lupini: { breve: 'Lupinen', parole: ['lupine'] },
    molluschi: { breve: 'Weichtiere', parole: ['weichtier'] },
  },
};

const FR: DicitureLingua = {
  locale: 'fr',
  ingredienti: 'Ingrédients :',
  date: {
    tmc: 'À consommer de préférence avant le',
    tmcMese: 'À consommer de préférence avant fin',
    scadenza: 'À consommer jusqu’au',
  },
  nutrizione: 'Déclaration nutritionnelle',
  per100g: 'pour 100 g',
  per100ml: 'pour 100 ml',
  nutrienti: {
    energia_kj: 'Énergie',
    energia_kcal: 'Énergie',
    grassi: 'Matières grasses',
    grassi_saturi: 'dont acides gras saturés',
    grassi_monoinsaturi: 'dont acides gras mono-insaturés',
    grassi_polinsaturi: 'dont acides gras polyinsaturés',
    carboidrati: 'Glucides',
    zuccheri: 'dont sucres',
    polioli: 'dont polyols',
    amido: 'dont amidon',
    fibre: 'Fibres alimentaires',
    proteine: 'Protéines',
    sale: 'Sel',
  },
  separatoreDecimale: ',',
  contiene: 'Contient',
  puoContenere: 'Peut contenir',
  allergeni: {
    glutine: {
      breve: 'gluten',
      parole: ['blé', 'épeautre', 'khorasan', 'seigle', 'orge', 'avoine', 'gluten'],
    },
    crostacei: { breve: 'crustacés', parole: ['crustacé'] },
    uova: { breve: 'œufs', parole: ['œuf', 'oeuf'] },
    pesce: { breve: 'poissons', parole: ['poisson'] },
    arachidi: { breve: 'arachides', parole: ['arachide'] },
    soia: { breve: 'soja', parole: ['soja'] },
    latte: { breve: 'lait', parole: ['lait'] },
    frutta_guscio: {
      breve: 'fruits à coque',
      parole: ['amande', 'noisette', 'noix', 'pécan', 'pistache', 'macadamia', 'queensland'],
    },
    sedano: { breve: 'céleri', parole: ['céleri'] },
    senape: { breve: 'moutarde', parole: ['moutarde'] },
    sesamo: { breve: 'sésame', parole: ['sésame'] },
    solfiti: { breve: 'sulfites', parole: ['sulfite', 'anhydride sulfureux'] },
    lupini: { breve: 'lupin', parole: ['lupin'] },
    molluschi: { breve: 'mollusques', parole: ['mollusque'] },
  },
};

const ES: DicitureLingua = {
  locale: 'es',
  ingredienti: 'Ingredientes:',
  date: {
    tmc: 'Consumir preferentemente antes del',
    tmcMese: 'Consumir preferentemente antes del fin de',
    scadenza: 'Fecha de caducidad',
  },
  nutrizione: 'Información nutricional',
  per100g: 'por 100 g',
  per100ml: 'por 100 ml',
  nutrienti: {
    energia_kj: 'Valor energético',
    energia_kcal: 'Valor energético',
    grassi: 'Grasas',
    grassi_saturi: 'de las cuales saturadas',
    grassi_monoinsaturi: 'de las cuales monoinsaturadas',
    grassi_polinsaturi: 'de las cuales poliinsaturadas',
    carboidrati: 'Hidratos de carbono',
    zuccheri: 'de los cuales azúcares',
    polioli: 'de los cuales polialcoholes',
    amido: 'de los cuales almidón',
    fibre: 'Fibra alimentaria',
    proteine: 'Proteínas',
    sale: 'Sal',
  },
  separatoreDecimale: ',',
  contiene: 'Contiene',
  puoContenere: 'Puede contener',
  allergeni: {
    glutine: {
      breve: 'gluten',
      parole: ['trigo', 'espelta', 'khorasan', 'centeno', 'cebada', 'avena', 'gluten'],
    },
    crostacei: { breve: 'crustáceos', parole: ['crustáceo'] },
    uova: { breve: 'huevos', parole: ['huevo'] },
    pesce: { breve: 'pescado', parole: ['pescado'] },
    arachidi: { breve: 'cacahuetes', parole: ['cacahuete'] },
    soia: { breve: 'soja', parole: ['soja'] },
    latte: { breve: 'leche', parole: ['leche'] },
    frutta_guscio: {
      breve: 'frutos de cáscara',
      parole: [
        'almendra',
        'avellana',
        'nuez',
        'nueces',
        'anacardo',
        'pacana',
        'pistacho',
        'macadamia',
      ],
    },
    sedano: { breve: 'apio', parole: ['apio'] },
    senape: { breve: 'mostaza', parole: ['mostaza'] },
    sesamo: { breve: 'sésamo', parole: ['sésamo'] },
    solfiti: { breve: 'sulfitos', parole: ['sulfito', 'dióxido de azufre'] },
    lupini: { breve: 'altramuces', parole: ['altramuz', 'altramuces'] },
    molluschi: { breve: 'moluscos', parole: ['molusco'] },
  },
};

export const DICITURE_ETICHETTA: Readonly<
  Record<'it' | 'en' | 'de' | 'fr' | 'es', DicitureLingua>
> = { it: IT, en: EN, de: DE, fr: FR, es: ES };
