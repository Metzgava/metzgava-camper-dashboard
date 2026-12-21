// I mezzi che si muovono a muscoli.
//
// Non consumano gasolio, non pagano pedaggi e non hanno un biglietto: i loro
// chilometri non vanno ne' nei totali del camper ne' nel secchio degli altri
// mezzi, che e' quello dei biglietti. Una traversata per Oban e quaranta
// chilometri a Vatersay non sono la stessa cosa, e sommarli direbbe un numero
// che resta plausibile e non e' piu' vero.
//
// Sta in una libreria e non dentro una rotta perche' lo guardano in due: i
// conti del viaggio e il calcolo delle varianti. Il browser ha il suo elenco
// uguale a questo - fra le due parti non c'e' un modulo in comune - e una prova
// li confronta.
export const A_MUSCOLI = new Set(['bici', 'piedi']);
