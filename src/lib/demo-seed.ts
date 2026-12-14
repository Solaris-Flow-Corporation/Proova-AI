import { Timestamp } from 'firebase-admin/firestore';
import { BUSINESS_TYPES } from '@/lib/business';

/**
 * Dados fictícios da conta demo (piloto), por categoria: 12 elogios, 2 críticas abertas no Inbox
 * e 5 avaliações do Google com resposta de IA pronta. O texto muda para o visitante se enxergar usando.
 */
type DemoSet = {
  company: string;
  praises: [string, number, number][];
  critics: [string, number, string[], string][];
  google: [string, number, string][];
};

const NAMES = [
 "Mariana Costa",
 "Rafael Almeida",
 "Juliana Prado",
 "Carlos Eduardo",
 "Fernanda Lima",
 "Bruno Teixeira",
 "Patrícia Nunes",
 "Lucas Ferreira",
 "Camila Rocha",
 "Eduardo Martins",
 "Aline Souza",
 "Thiago Barbosa"
];
const GOOGLE_NAMES = ['Ana Beatriz Silva', 'João Pedro Santos', 'Larissa Mendes', 'Ricardo Oliveira', 'Sandra Gomes'];
const CRITIC_NAMES = ['Roberta Dias', 'Marcelo Vieira'];
const REPLY = 'Muito obrigado pelo carinho! Ficamos muito felizes e esperamos você de novo em breve.';

const SETS: Record<string, DemoSet> = {
 "clinica": {
  "company": "Clínica Demo",
  "praises": [
   [
    "Atendimento impecável! Fui recebida com muito carinho e o doutor explicou tudo com clareza. Já indiquei para a família.",
    5,
    1
   ],
   [
    "Pontualidade e profissionalismo do início ao fim. Recomendo de olhos fechados.",
    5,
    0
   ],
   [
    "Consultório limpo, equipe atenciosa e resultado acima do esperado. Voltarei com certeza!",
    5,
    1
   ],
   [
    "Muito bom! Só o estacionamento é apertado, mas o atendimento compensa.",
    4,
    0
   ],
   [
    "Nunca fui tão bem atendida. Cada detalhe foi pensado para o conforto do paciente.",
    5,
    0
   ],
   [
    "Resolveram meu problema logo na primeira consulta. Equipe super competente.",
    5,
    1
   ],
   [
    "Fui muito bem orientada e me senti segura durante todo o tratamento.",
    5,
    0
   ],
   [
    "Ótima experiência, agendamento rápido e recepção educada.",
    4,
    0
   ],
   [
    "Simplesmente perfeito. Recomendo para quem busca cuidado de verdade.",
    5,
    0
   ],
   [
    "Me senti ouvido e bem cuidado do começo ao fim. Equipe nota 10!",
    5,
    1
   ],
   [
    "Voltei pela segunda vez e o padrão continua excelente. Parabéns a todos!",
    5,
    0
   ],
   [
    "Gostei muito do cuidado da equipe. Voltarei sim.",
    4,
    0
   ]
  ],
  "critics": [
   [
    "Esperei quase 40 minutos além do horário da consulta e ninguém avisou o motivo do atraso.",
    2,
    [
     "espera"
    ],
    "Olá! Sentimos muito pela espera e por não termos avisado. Vamos melhorar o aviso de atrasos aos pacientes. Podemos conversar para compensar essa experiência?"
   ],
   [
    "O atendimento foi bom, mas achei o valor da consulta acima do que foi informado no agendamento.",
    3,
    [
     "preco"
    ],
    "Olá! Obrigado pela sinceridade. Vamos rever a forma como informamos valores no agendamento para que tudo fique claro."
   ]
  ],
  "google": [
   [
    "Excelente atendimento, equipe simpática e consultório impecável. Super recomendo!",
    5,
    "Olá! Muito obrigado pela avaliação e pelo carinho. Foi um prazer cuidar de você, volte sempre!"
   ],
   [
    "Fui muito bem atendido e o resultado superou minhas expectativas.",
    5,
    "Olá! Ficamos muito felizes com seu comentário. Agradecemos a confiança!"
   ],
   [
    "Muito bom! Só precisei esperar um pouco, mas a consulta foi ótima.",
    4,
    "Olá! Obrigado pelo retorno. Vamos trabalhar para reduzir a espera. Agradecemos a visita!"
   ],
   [
    "Profissionais atenciosos e organizados. Melhor experiência que já tive.",
    5,
    "Olá! Que bom saber disso. Sua experiência motiva toda a equipe!"
   ],
   [
    "Gostei do atendimento, mas senti falta de mais opções de horário.",
    3,
    "Olá! Obrigado pela sugestão. Estamos avaliando ampliar nossos horários."
   ]
  ]
 },
 "hotel": {
  "company": "Pousada Demo",
  "praises": [
   [
    "Hospedagem incrível! Quarto impecável e café da manhã maravilhoso. Já reservamos a próxima viagem.",
    5,
    1
   ],
   [
    "Check-in rápido e equipe sempre sorrindo. Nos sentimos em casa.",
    5,
    0
   ],
   [
    "Vista linda, cama confortável e silêncio absoluto. Voltaremos com certeza!",
    5,
    1
   ],
   [
    "Muito bom! O wi-fi oscilou um pouco, mas o atendimento compensou.",
    4,
    0
   ],
   [
    "Melhor estadia da nossa viagem. Cada detalhe foi pensado para o hóspede.",
    5,
    0
   ],
   [
    "Resolveram nosso pedido de late check-out sem complicação. Equipe super atenciosa.",
    5,
    1
   ],
   [
    "Ambiente acolhedor e muito limpo. Perfeito para casais.",
    5,
    0
   ],
   [
    "Ótima localização e reserva sem burocracia.",
    4,
    0
   ],
   [
    "Simplesmente perfeito. Recomendo para quem busca descanso de verdade.",
    5,
    0
   ],
   [
    "Fomos muito bem recebidos e as dicas de passeios foram ótimas. Nota 10!",
    5,
    1
   ],
   [
    "Voltamos pela segunda vez e o padrão continua excelente. Parabéns a todos!",
    5,
    0
   ],
   [
    "Gostamos muito da pousada e do cuidado da equipe. Voltaremos sim.",
    4,
    0
   ]
  ],
  "critics": [
   [
    "Esperamos mais de uma hora para entrar no quarto no check-in e ninguém explicou o motivo.",
    2,
    [
     "espera"
    ],
    "Olá! Sentimos muito pela demora no check-in. Vamos reforçar a equipe nos horários de chegada. Podemos compensar sua estadia na próxima reserva?"
   ],
   [
    "A estadia foi boa, mas o valor do café da manhã extra não estava claro na reserva.",
    3,
    [
     "preco"
    ],
    "Olá! Obrigado pela sinceridade. Vamos deixar os valores adicionais claros desde a reserva."
   ]
  ],
  "google": [
   [
    "Hospedagem excelente, equipe simpática e quartos impecáveis. Super recomendo!",
    5,
    "Olá! Muito obrigado pela avaliação e pelo carinho. Foi um prazer receber você, volte sempre!"
   ],
   [
    "Fomos muito bem atendidos e a estadia superou nossas expectativas.",
    5,
    "Olá! Ficamos muito felizes com seu comentário. Esperamos vocês novamente!"
   ],
   [
    "Muito bom! Só o chuveiro demorou a esquentar, mas o atendimento foi ótimo.",
    4,
    "Olá! Obrigado pelo retorno. Já alertamos a manutenção. Agradecemos a estadia!"
   ],
   [
    "Equipe atenciosa e organizada. Melhor hospedagem que já tivemos.",
    5,
    "Olá! Que bom saber disso. Sua experiência motiva toda a equipe!"
   ],
   [
    "Gostamos da pousada, mas senti falta de mais opções no café da manhã.",
    3,
    "Olá! Obrigado pela sugestão. Vamos ampliar o cardápio do café."
   ]
  ]
 },
 "restaurante": {
  "company": "Restaurante Demo",
  "praises": [
   [
    "Comida maravilhosa e atendimento impecável! Já indiquei para toda a família.",
    5,
    1
   ],
   [
    "Pratos saborosos e serviço rápido. Recomendo de olhos fechados.",
    5,
    0
   ],
   [
    "Ambiente aconchegante, garçons atenciosos e sobremesa incrível. Voltarei com certeza!",
    5,
    1
   ],
   [
    "Muito bom! O salão estava barulhento, mas a comida compensa.",
    4,
    0
   ],
   [
    "Nunca comi tão bem. Cada prato chegou perfeito à mesa.",
    5,
    0
   ],
   [
    "Fizeram uma mesa especial para o aniversário sem complicação. Equipe super atenciosa.",
    5,
    1
   ],
   [
    "Tempero caprichado e porções generosas. Excelente custo-benefício.",
    5,
    0
   ],
   [
    "Ótima experiência, reserva fácil e atendimento educado.",
    4,
    0
   ],
   [
    "Simplesmente perfeito. Recomendo para quem busca comida de verdade.",
    5,
    0
   ],
   [
    "Fomos muito bem recebidos e as sugestões do chef foram ótimas. Nota 10!",
    5,
    1
   ],
   [
    "Voltei pela terceira vez e o padrão continua excelente. Parabéns a todos!",
    5,
    0
   ],
   [
    "Gostei muito da comida e do cuidado da equipe. Voltarei sim.",
    4,
    0
   ]
  ],
  "critics": [
   [
    "Esperamos quase 50 minutos pelo prato principal e ninguém deu satisfação.",
    2,
    [
     "espera"
    ],
    "Olá! Sentimos muito pela demora e pela falta de aviso. Vamos revisar o fluxo da cozinha nos horários de pico. Podemos te convidar para voltar e compensar?"
   ],
   [
    "A comida estava boa, mas achei o valor da porção acima do que o cardápio sugeria.",
    3,
    [
     "preco"
    ],
    "Olá! Obrigado pela sinceridade. Vamos revisar o cardápio para deixar porções e valores mais claros."
   ]
  ],
  "google": [
   [
    "Comida excelente, equipe simpática e ambiente impecável. Super recomendo!",
    5,
    "Olá! Muito obrigado pela avaliação e pelo carinho. Foi um prazer receber você, volte sempre!"
   ],
   [
    "Fomos muito bem atendidos e os pratos superaram nossas expectativas.",
    5,
    "Olá! Ficamos muito felizes com seu comentário. Esperamos você novamente!"
   ],
   [
    "Muito bom! Só esperamos um pouco pela mesa, mas a comida foi ótima.",
    4,
    "Olá! Obrigado pelo retorno. Vamos melhorar a espera por mesa. Agradecemos a visita!"
   ],
   [
    "Garçons atenciosos e pratos caprichados. Melhor restaurante da região.",
    5,
    "Olá! Que bom saber disso. Sua experiência motiva toda a equipe!"
   ],
   [
    "Gostei da comida, mas senti falta de mais opções vegetarianas.",
    3,
    "Olá! Obrigado pela sugestão. Estamos preparando novas opções vegetarianas."
   ]
  ]
 },
 "salao": {
  "company": "Salão Demo",
  "praises": [
   [
    "Amei o resultado! Atendimento impecável e o cabelo ficou exatamente como eu queria.",
    5,
    1
   ],
   [
    "Pontualidade e profissionalismo do início ao fim. Recomendo de olhos fechados.",
    5,
    0
   ],
   [
    "Ambiente lindo, equipe atenciosa e resultado acima do esperado. Voltarei com certeza!",
    5,
    1
   ],
   [
    "Muito bom! Só o estacionamento é apertado, mas o corte ficou ótimo.",
    4,
    0
   ],
   [
    "Nunca fui tão bem atendida. Cada detalhe foi pensado para a cliente.",
    5,
    0
   ],
   [
    "Resolveram minha coloração logo na primeira visita. Equipe super competente.",
    5,
    1
   ],
   [
    "Fui muito bem orientada sobre os cuidados com o cabelo. Excelente!",
    5,
    0
   ],
   [
    "Ótima experiência, agendamento rápido e atendimento educado.",
    4,
    0
   ],
   [
    "Simplesmente perfeito. Recomendo para quem busca qualidade de verdade.",
    5,
    0
   ],
   [
    "Barba e corte impecáveis. Me senti muito bem cuidado. Equipe nota 10!",
    5,
    1
   ],
   [
    "Voltei pela segunda vez e o padrão continua excelente. Parabéns a todos!",
    5,
    0
   ],
   [
    "Gostei muito do serviço e do cuidado da equipe. Voltarei sim.",
    4,
    0
   ]
  ],
  "critics": [
   [
    "Esperei mais de 40 minutos além do horário marcado e ninguém avisou o atraso.",
    2,
    [
     "espera"
    ],
    "Olá! Sentimos muito pela espera e por não termos avisado. Vamos melhorar o aviso de atrasos aos clientes. Podemos compensar na sua próxima visita?"
   ],
   [
    "Gostei do corte, mas o valor ficou acima do que foi combinado na marcação.",
    3,
    [
     "preco"
    ],
    "Olá! Obrigado pela sinceridade. Vamos deixar os valores claros no agendamento."
   ]
  ],
  "google": [
   [
    "Excelente atendimento, equipe simpática e salão impecável. Super recomendo!",
    5,
    "Olá! Muito obrigado pela avaliação e pelo carinho. Foi um prazer atender você, volte sempre!"
   ],
   [
    "Fui muito bem atendido e o resultado superou minhas expectativas.",
    5,
    "Olá! Ficamos muito felizes com seu comentário. Esperamos você novamente!"
   ],
   [
    "Muito bom! Só precisei esperar um pouco, mas o corte ficou ótimo.",
    4,
    "Olá! Obrigado pelo retorno. Vamos reduzir a espera. Agradecemos a visita!"
   ],
   [
    "Profissionais atenciosos e organizados. Melhor salão que já frequentei.",
    5,
    "Olá! Que bom saber disso. Sua experiência motiva toda a equipe!"
   ],
   [
    "Gostei do atendimento, mas senti falta de mais opções de horário aos sábados.",
    3,
    "Olá! Obrigado pela sugestão. Estamos avaliando ampliar os horários de sábado."
   ]
  ]
 }
};


type DemoPP = { color: string; hero: string; sub: string; about: string; address: string; faq: [string, string][] };
const PPS: Record<string, DemoPP> = {
  clinica: { color: '#3b82f6', hero: 'O que nossos pacientes dizem', sub: 'Cuidado de verdade, relatado por quem já passou por aqui.',
    about: 'Somos uma clínica focada em atendimento humano, pontual e sem pressa. Nossa equipe explica cada etapa do tratamento para você decidir com segurança.',
    address: 'Av. Exemplo, 1000 - Centro',
    faq: [['Como agendo uma consulta?', 'Pelo WhatsApp ou direto na recepção, em horário comercial.'], ['Vocês atendem por convênio?', 'Sim, trabalhamos com os principais convênios. Consulte a recepção.'], ['Posso remarcar minha consulta?', 'Claro! Avise com 24 horas de antecedência.']] },
  hotel: { color: '#0ea5e9', hero: 'O que nossos hóspedes dizem', sub: 'Estadias que viram boas lembranças.',
    about: 'Uma pousada acolhedora, com café da manhã caprichado e atendimento que faz você se sentir em casa. Ideal para casais, famílias e viagens de descanso.',
    address: 'Rua das Flores, 200 - Centro',
    faq: [['Qual o horário de check-in e check-out?', 'Check-in a partir das 14h e check-out até as 12h.'], ['O café da manhã está incluso?', 'Sim, servimos café da manhã completo todos os dias.'], ['Aceitam pets?', 'Aceitamos pets de pequeno porte mediante consulta prévia.']] },
  restaurante: { color: '#ef4444', hero: 'O que nossos clientes dizem', sub: 'Comida feita com carinho, servida com atenção.',
    about: 'Um restaurante de cozinha caseira, ingredientes frescos e ambiente aconchegante. Cada prato é preparado na hora, do jeito que você gosta.',
    address: 'Rua do Sabor, 45 - Centro',
    faq: [['Preciso reservar mesa?', 'Recomendamos reservar nos fins de semana pelo WhatsApp.'], ['Têm opções vegetarianas?', 'Sim, temos pratos vegetarianos no cardápio.'], ['Fazem entrega?', 'Sim, entregamos na região central.']] },
  salao: { color: '#a855f7', hero: 'O que nossos clientes dizem', sub: 'Cabelo, barba e autoestima em boas mãos.',
    about: 'Um salão com profissionais experientes, produtos de qualidade e atendimento no horário marcado. Aqui você sai com o visual que pediu.',
    address: 'Rua da Beleza, 88 - Centro',
    faq: [['Como agendo meu horário?', 'Pelo WhatsApp ou pelo Instagram, com a equipe de atendimento.'], ['Atendem sem hora marcada?', 'Sim, conforme a disponibilidade da agenda do dia.'], ['Quais formas de pagamento?', 'Pix, dinheiro e cartões de crédito e débito.']] },
};

export function demoTypeOrDefault(t: unknown): string {
  return BUSINESS_TYPES.some((b) => b.value === t) ? (t as string) : 'clinica';
}
export function demoSet(type: string) { return SETS[demoTypeOrDefault(type)]; }
export function demoCompanyName(type: string): string { return (SETS[type] ?? SETS.clinica).company; }
export const DEMO_PLACE_ID = 'demo-place';
export const DEMO_MAPS_URL = 'https://www.google.com/maps/search/?api=1&query=Proova+AI+Demo';

export const DEMO_COUNTERS = {
  testimonialsCount: 12,
  inboxNewCount: 2,
  collectionViewCount: 86,
  ppVisitCount: 214,
  googleRedirectCount: 37,
  whatsappClickCount: 21,
};

/** Grava os dados fictícios no lote (businesses/{bizId}/...). */
export function seedDemoData(db: FirebaseFirestore.Firestore, batch: FirebaseFirestore.WriteBatch, bizId: string, type: string) {
  const set = SETS[demoTypeOrDefault(type)];
  const now = Date.now();
  const DAY = 86400000;
  const biz = db.doc(`businesses/${bizId}`);

  const pp = PPS[demoTypeOrDefault(type)];
  batch.set(biz.collection('pp').doc('main'), {
    themeColor: pp.color, layout: 'grid',
    heroTitle: pp.hero, heroSubtitle: pp.sub,
    selectedTestimonialIds: set.praises.map((_, i) => `demo-t-${i + 1}`),
    whatsappEnabled: true, showLogo: true,
    studio: {
      about: { enabled: true, title: 'Sobre nós', text: pp.about },
      hours: { enabled: true, days: [0, 1, 2, 3, 4, 5, 6].map((d) => ({ closed: d === 6, from: '08:00', to: d === 5 ? '12:00' : '18:00' })), note: '' },
      faq: { enabled: true, items: pp.faq.map(([q, a], i) => ({ id: `f${i}`, q, a })) },
      socials: { enabled: true, instagram: '@proova.ai', facebook: '', tiktok: '', youtube: '', linkedin: '' },
      map: { enabled: true, address: pp.address, showAddress: true },
      showRating: true,
      order: ['testimonials', 'about', 'hours', 'faq', 'socials', 'map'],
    },
  });

  set.praises.forEach(([text, rating, withReply], i) => {
    batch.set(biz.collection('testimonials').doc(`demo-t-${i + 1}`), {
      userName: NAMES[i % NAMES.length], userEmail: null, rating, text, videoUrl: null, photoUrl: null,
      status: 'approved', hasContact: false, consent: true, demo: true,
      ...(withReply ? { aiReply: REPLY } : {}),
      createdAt: Timestamp.fromMillis(now - (i * 2 + 1) * DAY),
    });
  });

  set.critics.forEach(([text, rating, categories, aiReplyDraft], i) => {
    batch.set(biz.collection('private_feedbacks').doc(`demo-f-${i + 1}`), {
      userName: CRITIC_NAMES[i], userEmail: null, rating, text, categories, status: 'new', hasContact: false, aiReplyDraft, demo: true,
      createdAt: Timestamp.fromMillis(now - (i + 1) * DAY),
    });
  });

  set.google.forEach(([text, rating, aiReply], i) => {
    const id = `demo-review-${i + 1}`;
    batch.set(biz.collection('googleReviews').doc(id), {
      reviewId: id, authorName: GOOGLE_NAMES[i], rating, text,
      publishedAt: new Date(now - (i + 1) * 3 * DAY).toISOString(),
      reviewUrl: DEMO_MAPS_URL, ownerReply: null, placeId: DEMO_PLACE_ID,
      status: 'pending', aiReply, source: 'apify', demo: true,
      fetchedAt: Timestamp.fromMillis(now),
      expireAt: Timestamp.fromMillis(now + 30 * DAY),
    });
  });
}
