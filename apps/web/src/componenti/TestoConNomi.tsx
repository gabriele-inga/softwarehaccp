import { pezzi, useTraduci } from './nomi-interfaccia.js';

/** Un testo della guida o di un giro: i nomi presi dall'interfaccia sono in grassetto. */
export function TestoConNomi({ children }: { children: string }) {
  const traduci = useTraduci();
  return pezzi(children, traduci).map((p, i) =>
    p.nome ? (
      <strong key={i} className="font-semibold text-neutro-900">
        {p.testo}
      </strong>
    ) : (
      p.testo
    ),
  );
}
