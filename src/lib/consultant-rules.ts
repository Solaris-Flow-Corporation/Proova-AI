/**
 * @fileOverview Motor de Árvore de Decisão do Consultor Proova AI (Não-IA).
 * Estrutura hierárquica para guiar o usuário através das ferramentas da plataforma.
 */

import { PLAN_PRICE } from '@/lib/pp-plans';

interface TreeBranch {
  title: string;
  response: string;
  keys: string[];
}

export const CONSULTANT_TREE: Record<string, TreeBranch> = {
  '1': {
    title: 'Coleta (link e QR Code)',
    keys: ['1', 'coleta', 'coletar', 'qr', 'qrcode', 'cartaz', 'balcao'],
    response: "**🔗 Coleta de depoimentos**\n\n**Link de coleta:** envie pelo WhatsApp a todos os clientes após o atendimento. Você encontra o link em **Coleta**, no menu de baixo.\n\n**QR Code de balcão:** na mesma tela, toque em **QR Code de balcão**, imprima o cartaz e deixe no balcão ou na recepção.\n\n**O que acontece depois:** relatos de 1 a 3 estrelas vão para o **Inbox privado**. Depoimentos autorizados de 4 e 5 estrelas podem aparecer na sua página do Proova. Com o Google Maps vinculado, todos recebem o mesmo convite opcional para avaliar no Google, independentemente da nota.\n\n*Quer ver outro assunto? Escolha uma das opções abaixo.*"
  },
  '2': {
    title: 'Críticas (Inbox privado)',
    keys: ['2', 'shield', 'inbox', 'privado', 'critica', 'criticas', 'reclamacao'],
    response: "**🛡️ Críticas no Inbox privado**\n\n**O que é:** um canal privado do Proova para sua equipe atender quem deixou uma crítica. O cliente também pode avaliar no Google, independentemente da nota.\n\n**Como funciona:** quem dá nota de 1 a 3 envia o feedback para o seu Inbox e pode deixar um contato. Você é avisado por e-mail (e por push no celular no plano completo) e responde em 1 toque pelo WhatsApp ou e-mail, com uma mensagem pronta sugerida pela IA.\n\n**Vantagem:** você resolve cedo e pode recuperar o cliente.\n\n*Quer ver outro assunto? Escolha uma das opções abaixo.*"
  },
  '3': {
    title: 'Página pública',
    keys: ['3', 'bio', 'pp', 'pagina', 'vitrine', 'publica'],
    response: "**🌐 Página pública**\n\n**O que é:** uma página sua com os melhores depoimentos, a nota do Proova e um caminho direto para o seu WhatsApp.\n\n**Como usar:** coloque o link na bio do Instagram. Em **Pág. pública**, no menu de baixo, você copia o link e abre o editor para escolher cores, layout e blocos como Sobre, Horários, Perguntas e Mapa (conforme o seu plano).\n\n**Vantagem:** reúne a sua prova social em um só lugar e facilita o contato de novos clientes.\n\n*Quer ver outro assunto? Escolha uma das opções abaixo.*"
  },
  '4': {
    title: 'IA e Google',
    keys: ['4', 'ia', 'ai', 'resposta', 'respostas', 'google', 'gboost', 'maps', 'seo', 'avaliacao', 'avaliacoes'],
    response: "**✨ Respostas por IA e avaliações do Google**\n\n**Respostas por IA:** a IA escreve a resposta para depoimentos, críticas e avaliações do Google, no tom do seu negócio. Você revisa e envia. O limite é mensal e depende do plano; a resposta automática assim que o depoimento chega é do plano completo.\n\n**Avaliações do Google:** no plano completo o Proova busca as novas avaliações do seu perfil e já deixa a resposta pronta no painel.\n\n**Convite ao Google:** depois que o cliente envia o depoimento no Proova, ele pode optar por avaliar também no Google Maps. Com o perfil vinculado, o convite aparece para todos, independentemente da nota. O Proova não promete posição nas buscas.\n\n*Quer ver outro assunto? Escolha uma das opções abaixo.*"
  },
  '5': {
    title: 'Planos e Upgrade',
    keys: ['5', 'plano', 'valor', 'preco', 'upgrade'],
    response: `**💎 Planos Proova AI**\n\nO Proova AI é 100% pago, com **garantia de 7 dias e reembolso integral**. Sem plano ativo, o painel, o link de coleta e a página pública ficam fora do ar (os dados ficam salvos).\n\n• **Starter (${PLAN_PRICE.starter}/mês):** para começar: link de coleta, QR de balcão, página pública básica, Inbox privado e até 10 respostas por IA por mês.\n• **Proova AI mensal (${PLAN_PRICE.monthly}/mês):** todos os recursos: página completa e Studio, busca automática do Google, IA, Social Cards, métricas, vídeo-depoimento, sem \"Powered by\" e até 5 empresas.\n• **Proova AI anual (${PLAN_PRICE.yearly}/ano):** os mesmos recursos do mensal com 2 meses grátis.\n\n*Compare tudo em **www.useproovaai.com.br/pricing**.*\n\n*Quer ver outro assunto? Escolha uma das opções abaixo.*`
  },
  '6': {
    title: 'Falar com Humano',
    keys: ['6', 'humano', 'suporte', 'atendimento', 'contato'],
    response: "**🎧 Suporte Especializado**\n\nAbri um atendimento para você. Um consultor vai responder aqui no chat. Se você sair, avisamos pelo e-mail de cadastro.\n\n**Tempo médio de resposta:** 2 horas em horário comercial.\n\n*Quer ver outro assunto? Escolha uma das opções abaixo.*"
  },
  '7': {
    title: 'Encerrar Chat',
    keys: ['7', 'encerrar', 'fechar', 'limpar', 'sair'],
    response: "**⚠️ Confirmação de Encerramento**\n\nVocê escolheu encerrar o atendimento. Isso apagará permanentemente o seu histórico de mensagens e tickets ativos.\n\nPara confirmar, use **Encerrar atendimento** no botão de informações (ícone no topo do chat).\n\n*Qualquer outra mensagem cancelará o encerramento.*"
  }
};

export const getMainMenu = (userName: string) => `Olá, **${userName}**! 👋 **Como podemos ajudar?**

Escolha um assunto nas opções abaixo: Coleta, Críticas, Página pública, IA e Google ou Planos. Se for outra coisa, toque em **Outro** e escreva sua dúvida, ou em **Atendente** para falar com a equipe.`;

const norm = (m: string) => m.toLowerCase().trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** Qual opção do menu a mensagem escolheu: 'menu', uma chave ('1'..'7') ou null. Números só valem se forem a mensagem inteira. */
export function matchConsultantKey(message: string): string | null {
  const input = norm(message);
  if (input === '0' || ['ola', 'oi', 'ajuda', 'menu', 'inicio'].includes(input)) return 'menu';
  for (const key in CONSULTANT_TREE) {
    const hit = CONSULTANT_TREE[key].keys.some(k =>
      /^\d+$/.test(k) ? input === k : new RegExp(`(^|[^a-z0-9])${k}([^a-z0-9]|$)`).test(input));
    if (hit) return key;
  }
  return null;
}

export function getConsultantResponse(message: string, userName: string = 'Parceiro'): string {
  const key = matchConsultantKey(message);
  if (key === 'menu') return getMainMenu(userName);
  if (key) return CONSULTANT_TREE[key].response;
  return `Não identifiquei essa opção. 😕\n\n${getMainMenu(userName)}`;
}
