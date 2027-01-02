import type { TourStep } from '@/components/onboarding-tour';
import { REVIEW_RETENTION_DAYS } from './reviews/types';

export const dashboardTour: TourStep[] = [
  { target: 'nav-overview', title: 'Visão geral', text: 'Volte ao painel por este atalho no menu inferior.' },
  {
    target: 'nav-collect',
    title: 'Peça uma avaliação',
    text: 'Compartilhe o link de coleta pelo WhatsApp ou imprima o QR Code para o balcão.',
  },
  {
    target: 'nav-inbox',
    title: 'Inbox privado',
    text: 'Acompanhe críticas e responda a quem deixou contato. Qualquer cliente pode avaliar no Google, independentemente da nota.',
  },
  {
    target: 'nav-public',
    title: 'Página pública',
    text: 'Copie o link para a sua bio ou abra o editor para escolher os depoimentos e personalizar a página.',
  },
  {
    target: 'nav-support',
    title: 'Precisa de ajuda?',
    text: 'Consulte os tópicos do suporte ou peça atendimento.',
  },
  {
    target: 'menu',
    title: 'Menu lateral',
    text: 'Aqui ficam Métricas e ROI, Social Cards, planos e configurações da empresa.',
  },
  {
    target: 'dash-period',
    title: 'Filtre os resultados',
    text: 'Escolha 7 dias, 30 dias ou todo o período. Os cards e as listas usam a data de coleta na Proova e de importação do Google.',
  },
  {
    target: 'metrics',
    title: 'O que os quatro números mostram',
    text: 'Veja depoimentos aprovados, avaliações importadas do Google e quantas ainda aguardam resposta. O último card conta cada item com sugestão de IA salva uma vez, mesmo sem publicação.',
  },
  {
    target: 'reviews',
    title: 'Revise as sugestões',
    text: `As avaliações do Google ficam aqui por ${REVIEW_RETENTION_DAYS} dias. Use “Carregar mais” em cada lista para ver até 15 itens adicionais. Copiar uma resposta não a publica no Google.`,
  },
  {
    target: 'review-refresh',
    title: 'Atualizar agora',
    text: 'Confirme para buscar avaliações. Aguarde 5 horas desde a última busca manual ou automática. Cada empresa recebe no máximo uma busca automática por dia.',
  },
  {
    target: 'dash-help',
    title: 'Reveja este guia',
    text: 'Use este ícone para rever o tour. Para começar a receber depoimentos, escolha Coleta no menu inferior.',
  },
];

export function inboxTour(member: boolean): TourStep[] {
  return [
    {
      target: 'i-info',
      title: 'Inbox privado',
      text: 'As críticas de 1 a 3 estrelas ficam aqui. Responda a quem deixou contato e acompanhe cada atendimento.',
    },
    {
      target: 'i-stats',
      title: 'Como está o atendimento?',
      text: 'Os três primeiros números consideram as críticas recebidas nos últimos 30 dias. O último inclui todas as abertas há pelo menos 24 horas.',
    },
    {
      target: 'i-reasons',
      title: 'Motivos mais citados',
      text: 'Veja quais assuntos se repetiram nas críticas dos últimos 30 dias.',
    },
    {
      target: 'i-team',
      title: 'Convide sua equipe',
      text: 'Convide pelo e-mail do Google. A equipe pode acompanhar e resolver críticas. Só o dono pode arquivá-las.',
    },
    {
      target: 'i-curation',
      title: 'Curadoria',
      text: 'Aqui ficam as avaliações de 4 ou 5 estrelas enviadas só com a nota. Revise antes de aprovar a publicação.',
    },
    {
      target: 'i-filters',
      title: 'Encontre o que está pendente',
      text: 'Novas inclui todas as críticas abertas, mesmo as antigas. Use Resolvidas ou Todas para consultar o histórico. Ordene por urgência ou por data.',
    },
    {
      target: 'i-search',
      title: 'Busca e exportação',
      text: 'Busque por nome, texto ou motivo. Filtre por nota ou responsável. O CSV inclui todos os resultados do filtro, mesmo os que ainda não aparecem na tela.',
    },
    {
      target: 'i-card',
      title: 'Abra uma crítica',
      text:
        'Veja o relato e o contato disponível. Marque como resolvida ou reabra se precisar continuar.' +
        (member ? '' : ' Arquivar retira o item do Inbox e mantém a nota nas métricas.'),
    },
    {
      target: 'i-more',
      title: 'Veja mais críticas',
      text: 'Exiba mais 25 resultados sem perder os filtros.',
    },
    { target: 'i-help', title: 'Como funciona', text: 'Use este botão para rever o guia do Inbox.' },
  ];
}

export const metricsTour: TourStep[] = [
  {
    target: 'm-period',
    title: 'Período da coleta',
    text: 'Os últimos 7 ou 30 dias incluem hoje, no horário de Brasília. O filtro vale para os depoimentos aprovados e as notas. Visitas e cliques são acumulados.',
  },
  {
    target: 'm-gboost',
    title: 'Notas e convites ao Google',
    text: 'A média inclui notas privadas do Inbox. Os cliques para avaliar no Google são acumulados e não confirmam que a avaliação foi publicada.',
  },
  {
    target: 'm-bio',
    title: 'Página pública',
    text: 'Compare visitas e cliques no WhatsApp desde o início. Um clique indica interesse e não confirma que uma mensagem foi enviada.',
  },
  {
    target: 'm-charts',
    title: 'Volume e notas',
    text: 'Confira o volume diário de coleta e a distribuição das estrelas. O gráfico diário mostra até 30 dias, mesmo ao selecionar todo o período.',
  },
  {
    target: 'm-report',
    title: 'Relatório por e-mail',
    text: 'O e-mail resume os últimos 7 dias, seja qual for o período selecionado. Se aparecer um cadeado, consulte os planos que incluem o relatório.',
  },
];

export function settingsTour(select: (tab: string) => void): TourStep[] {
  const business = () => select('negocio');
  return [
    {
      target: 's-tabs',
      title: 'Configurações',
      text: 'Use Perfil para seus dados e plano, Empresa para dados comerciais e Google para conectar o Maps.',
      onEnter: () => select('perfil'),
    },
    {
      target: 's-plan',
      title: 'Sua assinatura',
      text: 'Confira o plano ativo e as opções da conta. Se pagou com outro e-mail, procure a opção de resgate.',
      onEnter: () => select('perfil'),
    },
    {
      target: 's-companies',
      title: 'Suas empresas',
      text: 'Confira qual empresa está ativa antes de editar. Dependendo do plano, você pode cadastrar outras empresas.',
      onEnter: business,
    },
    {
      target: 's-business',
      title: 'Identidade comercial',
      text: 'Revise nome, link público, setor, cidade e UF. Ao trocar o link, atualize também os materiais que você divulga.',
      onEnter: business,
    },
    {
      target: 's-whatsapp',
      title: 'WhatsApp da empresa',
      text: 'Informe o DDD e o número para receber mensagens dos clientes. Esse contato é opcional e todos podem avaliar no Google.',
      onEnter: business,
    },
    {
      target: 's-google',
      title: 'Google Maps',
      text: 'Busque a empresa e confira o endereço. Se ela não aparecer, use o link do Google Maps. O convite para avaliar vale para todas as notas.',
      onEnter: () => select('google'),
    },
    {
      target: 's-save',
      title: 'Salve as alterações',
      text: 'Use “Salvar Alterações” e aguarde a confirmação antes de sair.',
    },
  ];
}

export const editorTour: TourStep[] = [
  {
    target: 'e-panel',
    title: 'Personalize sua página',
    text: 'Use o painel de edição para escolher depoimentos, cores, textos e blocos. No celular, abra o painel por este botão.',
  },
  {
    target: 'e-preview',
    title: 'Prévia ao vivo',
    text: 'Confira como a página fica no celular enquanto você edita. As mudanças ainda não foram publicadas.',
  },
  {
    target: 'e-save',
    title: 'Publique as alterações',
    text: 'Salve e aguarde a confirmação. Se houver algum erro, revise os campos indicados antes de sair.',
  },
  {
    target: 'e-view',
    title: 'Confira a página pública',
    text: 'Visualizar abre a versão salva que seus clientes podem acessar.',
  },
];

export const cardsTour: TourStep[] = [
  {
    target: 'cards-search',
    title: 'Encontre um depoimento',
    text: 'Pesquise por nome ou trecho do relato. A busca considera os cards carregados. Use “Carregar mais” para buscar também nos anteriores.',
  },
  {
    target: 'cards-grid',
    title: 'Crie sua arte',
    text: 'Selecione um depoimento para abrir o estúdio. Escolha o formato e o modelo, confira o nome e o texto e baixe a arte para compartilhar.',
  },
];

export const supportTour: TourStep[] = [
  {
    target: 's-chips',
    title: 'Atalhos de suporte',
    text: 'Escolha um assunto para consultar as orientações. Se precisar escrever, use Outro quando essa opção estiver disponível.',
  },
  {
    target: 's-compose',
    title: 'Converse com o suporte',
    text: 'Descreva o que aconteceu e em qual tela. Não envie senhas nem dados de pagamento.',
  },
  {
    target: 's-info',
    title: 'Acompanhe o atendimento',
    text: 'Consulte o protocolo e o andamento do chamado. No celular, use o ícone de informação para abrir esses detalhes.',
  },
];

export const pricingTour: TourStep[] = [
  {
    target: 'plans',
    title: 'Escolha seu plano',
    text: 'Abra um plano para ver os recursos, o valor e a frequência da cobrança. No checkout da Cakto, use o e-mail do seu cadastro.',
  },
  {
    target: 'compare',
    title: 'Compare antes de assinar',
    text: 'Confira os recursos de cada plano e se a cobrança é mensal ou anual. Ao trocar, o cancelamento da assinatura anterior é solicitado após a confirmação do novo pagamento.',
  },
  {
    target: 'plans-faq',
    title: 'Renovação e preço de fundador',
    text: 'O preço de fundador continua nas renovações enquanto a mesma assinatura estiver ativa. Cancelar ou trocar de plano encerra esse desconto.',
  },
];
