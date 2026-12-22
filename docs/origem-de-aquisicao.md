# Origem do cadastro e da assinatura

Use links diferentes por peça, sem nomes, e-mails ou telefones nas UTMs. Exemplos para o gerador de links do painel em Growth:

- Direct do Reel — https://www.useproovaai.com.br/?utm_source=instagram&utm_medium=direct&utm_campaign=pagou-gostou&utm_content=reel-dhovs1bpvvu
- Bio — https://www.useproovaai.com.br/?utm_source=instagram&utm_medium=bio
- Prospecção — https://www.useproovaai.com.br/?utm_source=whatsapp&utm_medium=mensagem&utm_campaign=prospeccao

## Atribuição

O primeiro canal identificável nos 30 dias anteriores ao cadastro prevalece sobre acesso direto. Uma campanha identificada não é substituída por outra dentro da janela. A captura ocorre na home, planos, cadastro e login. Páginas de coleta e depoimentos não iniciam rastreamento. Na troca de navegador antes do cadastro, o link precisa manter as UTMs. Armazenamento bloqueado e links sem origem podem reduzir a cobertura. O canal é indicativo, nunca comprovação de identidade, de plano ou de pagamento.

Após o cadastro, users/{uid}.attribution acompanha a conta. No checkout a origem da conta tem prioridade sobre o navegador. A Cakto recebe apenas os parâmetros UTM disponíveis. O webhook usa a conta identificada e mantém paymentAttribution no perfil e attribution em payment_events. A ausência de UTMs no webhook não impede a atribuição de uma conta identificada. A compra pendente pode depender das UTMs devolvidas pela Cakto até o resgate. Não há preenchimento retroativo de dados desconhecidos.

## Publicação e teste

Publique as regras de firestore.rules no projeto Firebase correto junto com a aplicação. O deploy da Vercel sozinho não publica regras. Não há nova variável de ambiente. Publique também o painel. Atualize as URLs na bio e nas automações externas.

1. Em ambiente de teste, abra um link marcado em perfil limpo e crie uma conta. Repita com Google e com e-mail. Confira a origem na tela Usuários.
2. Em outro dispositivo, acesse a mesma conta e abra o checkout. Confira a origem na URL, os parâmetros da oferta e o valor do plano. Não é preciso pagar para este passo.
3. Em homologação, use um evento de aprovação de teste da Cakto vinculado à conta. Confira a origem em Pagamentos. Simule renovação e confira que Growth contabiliza só uma pessoa em Já pagaram. Um cancelamento deve reduzir ativos sem remover a conversão histórica.
