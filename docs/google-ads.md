# Google Ads e Proova AI

## Preparação

1. Na conta de conversões do Google Ads, ative a codificação automática e crie uma ação de **importação de conversões de cliques** para a primeira assinatura (tipo UPLOAD_CLICKS). Use a categoria Compra, valor dinâmico em BRL e ação principal. A janela de clique do Proova é de 30 dias. Confira os termos de dados de clientes exigidos pela conta.
2. Crie as ações de site secundárias que deseja acompanhar. No snippet de evento, a parte antes da barra em `AW-123456789/AbC` é o ID da tag e a parte depois é o rótulo da ação. A compra usa o ID numérico da ação de importação. Evite contabilizar a mesma compra também no checkout da Cakto ou no GA4.
3. Ative a [Data Manager API](https://console.cloud.google.com/apis/library/datamanager.googleapis.com) em um projeto Google Cloud. Configure a tela de consentimento OAuth e um cliente OAuth Web. Autorize um usuário com acesso de escrita à conta de conversões com o escopo `https://www.googleapis.com/auth/datamanager` e acesso offline. É possível usar o [OAuth Playground](https://developers.google.com/oauthplayground/) com credenciais próprias e o URI de redirecionamento `https://developers.google.com/oauthplayground`. Selecione acesso offline, autorize o escopo, troque o código e guarde o refresh token em segredo. Para aplicativos externos em teste o token pode expirar em sete dias. Use configuração adequada a produção antes de anunciar.
4. Na Vercel do aplicativo, configure as variáveis abaixo em Production e faça um novo deploy. Use um projeto ou conta de teste isolados se for configurar Preview. Não inclua segredos em arquivos públicos, capturas ou mensagens.

## Variáveis

| Variável | Valor |
| --- | --- |
| NEXT_PUBLIC_GOOGLE_ADS_ID | ID da tag, incluindo AW- |
| NEXT_PUBLIC_GOOGLE_ADS_VISIT_LABEL | Rótulo de visita à landing ou ao gerador |
| NEXT_PUBLIC_GOOGLE_ADS_QR_GENERATE_LABEL | Rótulo de geração |
| NEXT_PUBLIC_GOOGLE_ADS_QR_DOWNLOAD_LABEL | Rótulo de download |
| NEXT_PUBLIC_GOOGLE_ADS_SIGNUP_LABEL | Rótulo de cadastro concluído |
| NEXT_PUBLIC_GOOGLE_ADS_CHECKOUT_LABEL | Rótulo de início de checkout |
| GOOGLE_ADS_MODE | validate para validar, live para produção |
| GOOGLE_ADS_CUSTOMER_ID | 10 dígitos da conta de conversões |
| GOOGLE_ADS_MANAGER_ID | Opcional, 10 dígitos da administradora que concede acesso |
| GOOGLE_ADS_PURCHASE_ACTION_ID | ID numérico da ação de importação |
| GOOGLE_ADS_CLIENT_ID | ID do cliente OAuth |
| GOOGLE_ADS_CLIENT_SECRET | Segredo do cliente OAuth |
| GOOGLE_ADS_REFRESH_TOKEN | Token de atualização do usuário autorizado |

Cada rótulo é opcional. Sem ele a ação correspondente não é disparada. A tag requer o ID público. As credenciais do servidor não usam NEXT_PUBLIC. O diagnóstico e a rotina existente usam o CRON_SECRET já configurado. A integração usa a Data Manager API, sem token de desenvolvedor da Google Ads API.

## Testar sem compra

Em PowerShell, com CRON_SECRET já disponível na sessão, após o deploy:

```powershell
Invoke-RestMethod -Method Post -Uri 'https://www.useproovaai.com.br/api/google-ads/validate' -Headers @{Authorization = "Bearer $env:CRON_SECRET"}
```

Essa rota ignora o corpo e envia somente dados fictícios com [validateOnly](https://developers.google.com/data-manager/api/reference/rest/v1/events/ingest), mesmo em produção. Não consulta a Cakto nem grava no Firestore. Confira ok, validateOnly, requestId e warnings. O sucesso valida a chamada, sem provar correspondência com um clique real. config indica IDs ou segredos ausentes ou inválidos, oauth indica falha na troca do token, http_403 sugere conferir permissões e API habilitada. Com http_400, confira a ação de importação e o formato dos IDs. Um identificador fictício pode ser rejeitado pelo Google.

Em validate, a tag do navegador fica bloqueada. O servidor usa somente validação para as compras elegíveis. Para ativar, mude para live em Production e faça novo deploy. Verifique as ações secundárias com o Tag Assistant após consentir. Testes locais usam APIs simuladas e Firestore emulado. Nunca use uma conversão de compra do site para simular a compra principal.

## Limites e operação

A escolha do Google é independente do consentimento anterior da Meta. Consent Mode v2 básico, sem personalização ou Analytics. O último clique aceito no navegador é utilizado. Se houver vários IDs na URL, priorizamos GCLID, depois GBRAID e WBRAID. UTMs do painel mantêm a regra de primeira origem. Ao iniciar o checkout autenticado, sincronizamos o clique disponível por até 24 horas. Sem clique, sem autorização, em outro aparelho sem o ID ou com checkout anônimo, pode faltar atribuição. O pagamento continua normalmente.

A fila google_ads_purchases acompanha a primeira ativação paga por pedido ou resgate confirmado. Renovações e trocas ficam fora. A rotina cakto-switches usa o agendamento existente para novas tentativas e limpeza dos consentimentos vencidos em google_ads_consents. A validade lógica termina no prazo mesmo se a limpeza atrasar. O agendamento precisa continuar ativo. Opcionalmente habilite TTL no campo expiresAt dessa coleção. O hash do pedido permite deduplicação. Não há estorno automático no Google Ads em caso de reembolso.

Estados finais incluem validated, submitted, skipped, disabled e failed. submitted indica recebimento da requisição, sujeito ao processamento do Google. Acompanhe o diagnóstico da ação, os avisos e o requestId. Uma mudança de modo descarta pendências do modo anterior.
