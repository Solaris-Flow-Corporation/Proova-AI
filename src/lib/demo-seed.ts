import { Timestamp } from 'firebase-admin/firestore';

/** Dados fictícios da conta demo (piloto): 12 elogios, 2 críticas abertas no Inbox e 5 avaliações do Google com resposta de IA pronta. */

const PRAISES: Array<[string, number, string, string?]> = [
  ['Mariana Costa', 5, 'Atendimento impecável! Fui recebida com muito carinho e tudo foi explicado com clareza. Já indiquei para toda a família.', 'Muito obrigado, Mariana! Ficamos felizes em saber que você se sentiu acolhida. Estamos sempre à disposição.'],
  ['Rafael Almeida', 5, 'Pontualidade e profissionalismo do início ao fim. Recomendo de olhos fechados.'],
  ['Juliana Prado', 5, 'Ambiente limpo, equipe atenciosa e resultado acima do esperado. Voltarei com certeza!', 'Que alegria, Juliana! Obrigado pela confiança, te esperamos em breve.'],
  ['Carlos Eduardo', 4, 'Muito bom! Só o estacionamento é um pouco apertado, mas o atendimento compensa.'],
  ['Fernanda Lima', 5, 'Nunca fui tão bem atendida. Cada detalhe foi pensado para o nosso conforto.'],
  ['Bruno Teixeira', 5, 'Resolveram meu problema logo na primeira visita. Equipe super competente.', 'Obrigado, Bruno! Sua confiança é o nosso melhor resultado.'],
  ['Patrícia Nunes', 5, 'Fui muito bem orientada e me senti segura o tempo todo. Excelente!'],
  ['Lucas Ferreira', 4, 'Ótima experiência, agendamento rápido e atendimento educado.'],
  ['Camila Rocha', 5, 'Simplesmente perfeito. Recomendo para quem busca qualidade e atenção de verdade.'],
  ['Eduardo Martins', 5, 'Equipe nota 10! Me senti ouvido e bem cuidado do começo ao fim.', 'Muito obrigado, Eduardo! Foi um prazer receber você.'],
  ['Aline Souza', 5, 'Voltei pela segunda vez e o padrão continua excelente. Parabéns a todos!'],
  ['Thiago Barbosa', 4, 'Gostei muito do serviço e do cuidado da equipe. Voltarei sim.'],
];

const CRITICS: Array<[string, number, string, string[], string]> = [
  ['Roberta Dias', 2, 'Esperei quase 40 minutos além do horário marcado e ninguém avisou o motivo do atraso.', ['espera'],
    'Olá, Roberta! Sentimos muito pela espera e por não termos avisado. Vamos melhorar nosso aviso de atrasos. Podemos conversar para compensar essa experiência?'],
  ['Marcelo Vieira', 3, 'O atendimento foi bom, mas achei o valor um pouco acima do esperado para o que foi explicado no início.', ['preco'],
    'Olá, Marcelo! Obrigado pela sinceridade. Vamos revisar a forma como apresentamos valores para que tudo fique claro desde o início.'],
];

const GOOGLE: Array<[string, number, string, string]> = [
  ['Ana Beatriz Silva', 5, 'Excelente atendimento, equipe muito simpática e ambiente impecável. Super recomendo!',
    'Olá, Ana Beatriz! Muito obrigado pela avaliação e pelo carinho. Foi um prazer atender você, volte sempre!'],
  ['João Pedro Santos', 5, 'Fui muito bem atendido e o resultado superou minhas expectativas.',
    'Olá, João Pedro! Ficamos muito felizes com seu comentário. Agradecemos a confiança e esperamos você novamente!'],
  ['Larissa Mendes', 4, 'Muito bom! Só precisei esperar um pouco, mas o atendimento foi ótimo.',
    'Olá, Larissa! Obrigado pelo retorno. Vamos trabalhar para reduzir o tempo de espera. Agradecemos a visita!'],
  ['Ricardo Oliveira', 5, 'Profissionais atenciosos e organizados. Melhor experiência que já tive.',
    'Olá, Ricardo! Que bom saber disso. Obrigado por compartilhar sua experiência, ela motiva toda a equipe!'],
  ['Sandra Gomes', 3, 'Gostei do atendimento, mas senti falta de mais opções de horário.',
    'Olá, Sandra! Obrigado pela sugestão. Estamos avaliando ampliar nossos horários. Agradecemos o feedback!'],
];

export const DEMO_PLACE_ID = 'demo-place';
export const DEMO_MAPS_URL = 'https://www.google.com/maps/search/?api=1&query=Proova+AI+Demo';

export const DEMO_COUNTERS = {
  testimonialsCount: PRAISES.length,
  inboxNewCount: CRITICS.length,
  collectionViewCount: 86,
  ppVisitCount: 214,
  googleRedirectCount: 37,
  whatsappClickCount: 21,
};

/** Grava os dados fictícios no lote (businesses/{bizId}/...). */
export function seedDemoData(db: FirebaseFirestore.Firestore, batch: FirebaseFirestore.WriteBatch, bizId: string) {
  const now = Date.now();
  const DAY = 86400000;
  const biz = db.doc(`businesses/${bizId}`);

  PRAISES.forEach(([userName, rating, text, aiReply], i) => {
    batch.set(biz.collection('testimonials').doc(), {
      userName, userEmail: null, rating, text, videoUrl: null, photoUrl: null,
      status: 'approved', hasContact: false, consent: true, demo: true,
      ...(aiReply ? { aiReply } : {}),
      createdAt: Timestamp.fromMillis(now - (i * 2 + 1) * DAY),
    });
  });

  CRITICS.forEach(([userName, rating, text, categories, aiReplyDraft], i) => {
    batch.set(biz.collection('private_feedbacks').doc(), {
      userName, userEmail: null, rating, text, categories, status: 'new', hasContact: false, aiReplyDraft, demo: true,
      createdAt: Timestamp.fromMillis(now - (i + 1) * DAY),
    });
  });

  GOOGLE.forEach(([authorName, rating, text, aiReply], i) => {
    const id = `demo-review-${i + 1}`;
    batch.set(biz.collection('googleReviews').doc(id), {
      reviewId: id, authorName, rating, text,
      publishedAt: new Date(now - (i + 1) * 3 * DAY).toISOString(),
      reviewUrl: DEMO_MAPS_URL, ownerReply: null, placeId: DEMO_PLACE_ID,
      status: 'pending', aiReply, source: 'apify', demo: true,
      fetchedAt: Timestamp.fromMillis(now),
      expireAt: Timestamp.fromMillis(now + 30 * DAY),
    });
  });
}
