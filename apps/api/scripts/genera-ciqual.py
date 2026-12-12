#!/usr/bin/env python3
"""
F-313: genera `src/banca-dati/ciqual-2025.tsv` dalla tabella Ciqual 2025 (ANSES, Licence
Ouverte / Etalab 2.0). Solo libreria standard; nessun codice dei file scaricati viene eseguito.

Uso (dalla cartella apps/api, con i file scaricati da https://doi.org/10.57745/RDMHWY):
  python3 -I scripts/genera-ciqual.py <Table Ciqual 2025_FR_2025_11_03.xlsx> <alim_2025_11_03.xml>

Valori: numero con il punto decimale; vuoto = non noto («-»); `t` = «traces»; `<x` = «< x».
I valori non si modificano (condizione della licenza): la conversione per il software è in
`src/banca-dati/ciqual.ts` ed è dichiarata all'utente.
Fonte: docs/ricerche/F-313-banca-dati-ingredienti.md
"""
import re
import sys
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

NS = {'m': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
# Codice del software → inizio dell'intestazione Ciqual (senza a capo, minuscolo).
COLONNE = [
    ('energia_kj', 'energie, règlement ue n° 1169/2011 (kj/100 g)'),
    ('energia_kcal', 'energie, règlement ue n° 1169/2011 (kcal/100 g)'),
    ('grassi', 'lipides (g/100 g)'),
    ('grassi_saturi', 'ag saturés (g/100 g)'),
    ('grassi_monoinsaturi', 'ag monoinsaturés (g/100 g)'),
    ('grassi_polinsaturi', 'ag polyinsaturés (g/100 g)'),
    ('carboidrati', 'glucides (g/100 g)'),
    ('zuccheri', 'sucres (g/100 g)'),
    ('polioli', 'polyols totaux (g/100 g)'),
    ('amido', 'amidon (g/100 g)'),
    ('fibre', 'fibres alimentaires (g/100 g)'),
    ('proteine', 'protéines, n x 6.25 (g/100 g)'),
    ('sale', 'sel chlorure de sodium (g/100 g)'),
]


def colonna(rif: str) -> int:
    n = 0
    for c in re.match(r'[A-Z]+', rif).group(0):
        n = n * 26 + ord(c) - 64
    return n - 1


def norma(s: str) -> str:
    # Le intestazioni hanno a capo al posto di alcune «/»: si confrontano senza.
    return re.sub(r'[\s/]+', ' ', s).strip().lower()


def valore(s: str) -> str:
    s = s.strip()
    if s in ('', '-'):
        return ''
    if s.lower() == 'traces':
        return 't'
    meno = s.startswith('<')
    n = re.sub(r'\s+', '', s.lstrip('<')).replace(',', '.')
    float(n)  # solleva se il formato non è quello atteso
    return ('<' if meno else '') + n


def main(xlsx: str, xml: str) -> None:
    z = zipfile.ZipFile(xlsx)
    condivise = [
        ''.join(t.text or '' for t in si.iter(f"{{{NS['m']}}}t"))
        for si in ET.fromstring(z.read('xl/sharedStrings.xml')).findall('m:si', NS)
    ]
    righe = []
    for r in ET.fromstring(z.read('xl/worksheets/sheet1.xml')).iter(f"{{{NS['m']}}}row"):
        celle = {}
        for c in r.findall('m:c', NS):
            v = c.find('m:v', NS)
            testo = ''
            if c.get('t') == 's' and v is not None:
                testo = condivise[int(v.text)]
            elif c.get('t') == 'inlineStr':
                testo = ''.join(t.text or '' for t in c.iter(f"{{{NS['m']}}}t"))
            elif v is not None:
                testo = v.text or ''
            celle[colonna(c.get('r'))] = testo
        righe.append(celle)
    intest = {norma(v): k for k, v in righe[0].items()}
    def indice(inizio: str) -> int:
        trovate = [k for h, k in intest.items() if h.startswith(norma(inizio))]
        if len(trovate) != 1:
            raise SystemExit(f'Colonna non trovata o ambigua: {inizio}')
        return trovate[0]
    i_codice, i_nome = indice('alim_code'), indice('alim_nom_fr')
    indici = [indice(h) for _, h in COLONNE]
    inglesi = {}
    for a in ET.parse(xml).getroot().iter('ALIM'):
        inglesi[(a.findtext('alim_code') or '').strip()] = (a.findtext('alim_nom_eng') or '').strip()
    out = ['\t'.join(['codice', 'nome_fr', 'nome_en'] + [c for c, _ in COLONNE])]
    for r in righe[1:]:
        codice = r.get(i_codice, '').strip()
        if not codice:
            continue
        nome = re.sub(r'\s+', ' ', r.get(i_nome, '')).strip()
        out.append('\t'.join([codice, nome, inglesi.get(codice, '')] + [valore(r.get(i, '')) for i in indici]))
    dest = Path(__file__).resolve().parent.parent / 'src' / 'banca-dati' / 'ciqual-2025.tsv'
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text('\n'.join(out) + '\n', encoding='utf-8')
    print(f'{len(out) - 1} alimenti → {dest}')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
