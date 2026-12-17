/**
 * Base de conhecimento do assistente de suporte do Proova AI.
 *
 * Só entra aqui o que é seguro e público: como o produto funciona, planos, preços e limites.
 * NUNCA colocar segredos, chaves, regras internas de antifraude, dados de outros clientes ou
 * detalhes de infraestrutura. Para atualizar o assistente, edite este arquivo.
 */
export const PROOVA_KNOWLEDGE = `
# O que é o Proova AI
Plataforma de prova social para negócios locais (clínicas, hotéis, restaurantes, salões e similares).
O cliente deixa um elogio por um link ou QR Code, a empresa exibe os melhores numa página pública, e as críticas
vão para um Inbox privado, sem aparecer para ninguém. A IA ajuda a responder depoimentos e avaliações do Google.

# Coleta (link e QR Code)
- Cada empresa tem um link de coleta e um QR Code. Ficam em "Coleta" (menu inferior); o QR Code tem botão próprio na tela de coleta.
- O cliente escolhe a nota. Notas altas (elogios) podem ir para a página pública; notas baixas (críticas) vão para o Inbox privado.
- Quem dá 4 ou 5 estrelas pode deixar WhatsApp ou e-mail para a empresa agradecer pessoalmente.
- O QR Code pode ser impresso e colocado no balcão, recepção, mesa ou quarto.

# Inbox privado (críticas)
- Críticas ficam só para a empresa, no "Inbox" (menu inferior, com contador de novas).
- A empresa pode responder ao cliente e marcar como resolvida. A IA pode sugerir uma mensagem de retorno.
- Isso evita que o problema vire uma avaliação ruim pública.

# Página pública
- Vitrine de depoimentos da empresa, ideal para link da bio, WhatsApp e site. Editada em "Pág. pública" no menu inferior.
- Dá para escolher quais depoimentos aparecem, a cor, o layout, adicionar sobre, horários, redes sociais, FAQ e mapa (conforme o plano).
- Rodapé "Powered by Proova AI": só o plano completo pode ocultar.
- Endereço personalizado (slug) e botão de WhatsApp conforme o plano.
- Widgets: mural de depoimentos que pode ser embutido em um site.

# IA e Google
- A IA escreve respostas públicas para depoimentos e para avaliações do Google, no tom da empresa. A empresa sempre pode editar antes de publicar.
- Cada plano tem uma cota mensal de respostas com IA; ela renova todo mês.
- A busca automática de avaliações do Google e a resposta automática assim que um depoimento chega existem só no plano completo.
- As respostas do Google são copiadas e coladas no Google Maps pela própria empresa (o Proova não publica no Google por você).

# Planos e preços (valores podem mudar com o crescimento da plataforma)
- Starter: R$ 24,99/mês. Para testar. 1 empresa, até 10 depoimentos na página, layout em grade, botão de WhatsApp, 2 seções de texto livre, 10 respostas de IA por mês. Não inclui FAQ, redes sociais, mapa, endereço personalizado, remoção da marca, resposta automática, busca automática do Google, avisos no celular.
- Proova AI mensal: R$ 89,99/mês. Tudo liberado, até 5 empresas, cota ampla de IA, respostas automáticas, busca automática de avaliações do Google, avisos e lembretes.
- Proova AI anual: R$ 899,99/ano (cerca de R$ 75,00 por mês, 2 meses grátis). Mesmos recursos do mensal.
- Os 99 centavos do valor são a taxa do checkout. O pagamento é feito no checkout seguro (Cakto).
- Existe garantia de 7 dias após a compra, conforme a política de reembolso.
- Para trocar de plano, use "Planos" no menu da conta.

# Demonstração
- Na tela inicial e no login há o botão de demonstração: uma conta de teste de 5 minutos com dados fictícios, só para explorar.

# Social Cards
- Está em manutenção e melhorias no momento, ainda indisponível para a maioria dos usuários.

# Suporte
- O atendimento humano é feito por ticket no próprio chat. Resposta em até 2 horas em horário comercial; planos pagos têm fila de prioridade.

# O QUE EXIGE UMA PESSOA DA EQUIPE (não resolva sozinho, abra um chamado)
- Cobrança: pagamento não reconhecido, cobrança duplicada, reembolso, cancelamento, troca de cartão, nota fiscal.
- Conta: não consegue entrar, trocar e-mail, excluir conta ou dados, acesso de outra pessoa, suspeita de invasão.
- Erro ou bug que a orientação básica não resolveu, ou algo que o usuário diz que "parou de funcionar".
- Plano pago que não liberou depois do pagamento.
- Denúncia, conteúdo ofensivo, assunto jurídico ou LGPD.
- Parcerias, imprensa, pedidos de recurso novo e qualquer pergunta cuja resposta não esteja neste documento.
`;
