/**
 * Base de conhecimento do assistente de suporte do Proova AI.
 *
 * Esta base é COMPLEMENTAR: só descreve fatos do produto. Regras, políticas e leis devem ser pesquisadas em fontes oficiais.
 * Só entra aqui o que é seguro e público: como o produto funciona, planos, preços e limites.
 * NUNCA colocar segredos, chaves, regras internas de antifraude, dados de outros clientes ou
 * detalhes de infraestrutura. Para atualizar o assistente, edite este arquivo.
 */
export const PROOVA_KNOWLEDGE = `
# O que é o Proova AI
Plataforma de prova social para negócios locais (clínicas, hotéis, restaurantes, salões e similares).
O cliente conta como foi a experiência por um link ou QR Code. A empresa pode destacar depoimentos autorizados na página pública do Proova e responder a críticas pelo Inbox privado.
Qualquer cliente pode avaliar a empresa no Google, independentemente da nota dada no Proova. A IA ajuda a responder depoimentos e avaliações do Google.

# Coleta (link e QR Code)
- Cada empresa tem um link de coleta e um QR Code. Ficam em "Coleta" (menu inferior); o QR Code tem botão próprio na tela de coleta.
- Compartilhe o link com todos os clientes. A nota define o destino do relato dentro do Proova. Ela nunca restringe o convite para avaliar no Google.
- Clientes de qualquer nota podem deixar WhatsApp ou e-mail para receber um retorno.
- O QR Code pode ser impresso e colocado no balcão, recepção, mesa ou quarto.

# Inbox privado (críticas)
- Relatos de 1 a 3 estrelas enviados pelo link vão para o Inbox da equipe (menu inferior) e ficam fora da página pública do Proova.
- A empresa pode responder ao cliente e marcar como resolvida. A IA pode sugerir uma mensagem de retorno.
- Serve para a empresa resolver o problema direto com o cliente. O contato com a equipe é opcional. O cliente continua livre para avaliar no Google.

# Página pública
- Vitrine de depoimentos da empresa, ideal para link da bio, WhatsApp e site. Editada em "Pág. pública" no menu inferior.
- Dá para escolher quais depoimentos aparecem, a cor, o layout, adicionar sobre, horários, redes sociais, FAQ e mapa (conforme o plano).
- Rodapé "Powered by Proova AI": só o plano completo pode ocultar.
- Endereço personalizado (slug) e botão de WhatsApp conforme o plano.
- Widgets: mural de depoimentos que pode ser embutido em um site.

# Avaliações no Google: o que o Proova faz e não faz (fatos do produto)
- Com o Google Maps vinculado, todo cliente que envia um depoimento vê o convite opcional "Avaliar também no Google", independentemente da nota. Nunca sugira convidar apenas quem elogiou a empresa.
- Os depoimentos da página pública do Proova são da própria empresa (prova social do site/bio) e NÃO são avaliações do Google. A empresa escolhe quais exibir na página dela.
- O Proova não publica, não edita e não apaga avaliações no Google. Ele só LÊ avaliações públicas da ficha e sugere respostas, que a empresa copia e publica.
- Se o usuário perguntar se uma prática é permitida pelo Google ou pela lei (por exemplo, selecionar quem pode avaliar, oferecer incentivo por avaliação, avaliações falsas), isso deve ser respondido com pesquisa em fontes oficiais, não com esta base.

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
- O chat de suporte abre com opções; o campo de digitar só aparece ao escolher "Outro". Nele, um assistente de IA responde dúvidas e, quando precisa de uma pessoa, abre um chamado.
- O atendimento humano é feito por ticket no próprio chat. Resposta em até 2 horas em horário comercial; planos pagos têm fila de prioridade.
- No cadastro há um campo opcional de WhatsApp para suporte. Quem informa aceita (nos Termos de Uso) receber mensagens do suporte do Proova AI nesse número; a equipe entra em contato em até 24 horas para dar boas-vindas.

# Menu lateral
- O menu lateral mostra a conta e o plano e permite ativar ou desativar os avisos no celular (planos pagos). O link de coleta e a página pública ficam em "Coleta" e "Pág. pública" no menu inferior.

# O QUE EXIGE UMA PESSOA DA EQUIPE (não resolva sozinho, abra um chamado)
- Cobrança: pagamento não reconhecido, cobrança duplicada, reembolso, cancelamento, troca de cartão, nota fiscal.
- Conta: não consegue entrar, trocar e-mail, excluir conta ou dados, acesso de outra pessoa, suspeita de invasão.
- Erro ou bug que a orientação básica não resolveu, ou algo que o usuário diz que "parou de funcionar".
- Plano pago que não liberou depois do pagamento.
- Denúncia, conteúdo ofensivo, assunto jurídico ou LGPD.
- Parcerias, imprensa, pedidos de recurso novo e qualquer pergunta cuja resposta não esteja neste documento.
`;
