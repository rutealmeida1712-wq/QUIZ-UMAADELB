import type { DifficultyLevel } from '../types';

export interface SeedQuestion {
  id: string;
  statement: string;
  options: [string, string, string, string];
  correctIndex: number;
  theme: string;
  difficulty: DifficultyLevel;
  points: number;
  reference: string;
  explanation: string;
}

export const SEED_QUESTIONS: SeedQuestion[] = [
  {
    id: 'q-armadura-deus',
    statement: 'Segundo Efésios 6, qual peça da armadura de Deus é descrita como "a espada do Espírito"?',
    options: ['A couraça da justiça', 'O escudo da fé', 'A palavra de Deus', 'O capacete da salvação'],
    correctIndex: 2,
    theme: 'Cartas Paulinas',
    difficulty: 'Fácil',
    points: 1,
    reference: 'Efésios 6:17',
    explanation: 'Paulo exorta os crentes a tomarem o capacete da salvação e "a espada do Espírito, que é a palavra de Deus".',
  },
  {
    id: 'q-timoteo-mocidade',
    statement: 'Em qual carta o apóstolo Paulo escreveu: "Ninguém despreze a tua mocidade; mas sê o exemplo dos fiéis"?',
    options: ['2 Coríntios', '1 Timóteo', 'Tito', 'Filipenses'],
    correctIndex: 1,
    theme: 'Cartas Paulinas',
    difficulty: 'Fácil',
    points: 1,
    reference: '1 Timóteo 4:12',
    explanation: 'Paulo orienta o jovem pastor Timóteo a liderar pelo exemplo na palavra, no trato, no amor, na fé e na pureza.',
  },
  {
    id: 'q-salmo-119',
    statement: 'De acordo com o Salmo 119:9, como pode o jovem manter puro o seu caminho?',
    options: ['Afastando-se de toda cidade', 'Jejuando sete dias seguidos', 'Observando-o conforme a Palavra de Deus', 'Decorando apenas os provérbios'],
    correctIndex: 2,
    theme: 'Salmos e Provérbios',
    difficulty: 'Fácil',
    points: 1,
    reference: 'Salmo 119:9',
    explanation: 'O salmista responde diretamente: "Observando-o conforme a tua palavra".',
  },
  {
    id: 'q-ferro-afia',
    statement: 'Qual versículo bíblico declara: "Assim como o ferro afia o ferro, o homem afia o seu companheiro"?',
    options: ['Eclesiastes 4:9', 'Provérbios 27:17', 'Salmo 133:1', 'Provérbios 3:5'],
    correctIndex: 1,
    theme: 'Salmos e Provérbios',
    difficulty: 'Médio',
    points: 1,
    reference: 'Provérbios 27:17',
    explanation: 'Provérbios 27:17 ensina que a comunhão sincera fortalece e aperfeiçoa mutuamente os servos de Deus.',
  },
  {
    id: 'q-daniel-proposito',
    statement: 'Na Babilônia, qual foi a primeira atitude registrada de Daniel diante das iguarias reais?',
    options: ['Assentou no coração não se contaminar', 'Aceitou por medo do rei', 'Fugiu para o deserto', 'Pediu permissão aos magos'],
    correctIndex: 0,
    theme: 'Profetas',
    difficulty: 'Médio',
    points: 1,
    reference: 'Daniel 1:8',
    explanation: 'Daniel propôs em seu coração não se contaminar com as iguarias do rei, demonstrando firmeza ainda jovem.',
  },
  {
    id: 'q-pentecostes-atos',
    statement: 'Qual profeta do Antigo Testamento Pedro citou no dia de Pentecostes sobre o derramamento do Espírito?',
    options: ['Isaías', 'Ezequiel', 'Joel', 'Malaquias'],
    correctIndex: 2,
    theme: 'Atos e Igreja Primitiva',
    difficulty: 'Médio',
    points: 1,
    reference: 'Atos 2:16-17',
    explanation: 'Pedro declarou que aquele mover era o cumprimento da profecia de Joel: "Derramarei do meu Espírito sobre toda a carne".',
  },
  {
    id: 'q-fornalha-sadraque',
    statement: 'Quantas vezes mais Nabucodonosor ordenou que a fornalha fosse aquecida para Sadraque, Mesaque e Abede-Nego?',
    options: ['Três vezes mais', 'Cinco vezes mais', 'Sete vezes mais', 'Dez vezes mais'],
    correctIndex: 2,
    theme: 'Profetas',
    difficulty: 'Difícil',
    points: 1,
    reference: 'Daniel 3:19',
    explanation: 'Enfurecido com a fidelidade dos três jovens hebreus, o rei ordenou aquecer a fornalha sete vezes mais do que o costume.',
  },
  {
    id: 'q-josue-esforca',
    statement: 'Após a morte de Moisés, quantas vezes Deus diz expressamente "Esforça-te e tem bom ânimo" a Josué em Josué 1?',
    options: ['Duas vezes', 'Três vezes', 'Quatro vezes', 'Sete vezes'],
    correctIndex: 1,
    theme: 'Antigo Testamento',
    difficulty: 'Difícil',
    points: 1,
    reference: 'Josué 1:6, 7 e 9',
    explanation: 'Deus repete essa ordem três vezes nos versículos 6, 7 e 9 (e os líderes das tribos a reforçam no versículo 18).',
  },
];

export const SEED_ANNOUNCEMENTS = [
  {
    id: 'aviso-boas-vindas',
    title: 'Bem-vindos ao Desafio Bíblico UMAADELB',
    body: 'Nosso propósito é incentivar a leitura diária das Escrituras e fortalecer a comunhão entre jovens e adolescentes. Participe dos desafios publicados e acompanhe seu crescimento no ranking geral!',
    category: 'Desafio' as const,
    pinned: true,
    published: true,
  },
  {
    id: 'aviso-culto-jovens',
    title: 'Culto da Mocidade – Forjados em Cristo',
    body: 'No próximo sábado teremos nosso culto especial com louvor, ministração da Palavra e reconhecimento dos destaques do mês no Quiz Bíblico. Traga um amigo!',
    category: 'Culto' as const,
    pinned: false,
    published: true,
  },
];
