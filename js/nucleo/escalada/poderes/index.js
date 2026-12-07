// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · TODOS OS PODERES E REGRAS DE BOSS, NUM REGISTRO SÓ
   A ordem desta lista é a ordem em que os efeitos de um mesmo momento rodam (veja
   registro.js). Onde mexer: um arquivo novo de poderes entra aqui. tests/node/poderes.mjs confere que todo poder do catálogo já feito está registrado. */
import { criarRegistro } from './registro.js';
import espadas from './espadas.js';
import copas from './copas.js';
import ouros from './ouros.js';
import paus from './paus.js';
import regrasBosses from './regras-bosses.js';
import reliquias from './reliquias.js';
import duos from './duos.js';
import afinidade from './afinidade.js';
import elites from './elites.js';
import truques from './truques.js';
import apostadores from './apostadores.js';

const PODERES = criarRegistro([...espadas, ...copas, ...ouros, ...paus, ...duos, ...afinidade, ...regrasBosses, ...elites, ...truques, ...apostadores, ...reliquias]);

export { PODERES };
