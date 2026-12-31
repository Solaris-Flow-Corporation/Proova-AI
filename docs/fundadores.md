# Fundadores do Proova AI

## Preparação

Crie ofertas recorrentes separadas na Cakto. Configure o preço também nas renovações. O Proova não altera o valor cobrado pela Cakto.

| Oferta | Preço | URL completa em pay.cakto.com.br | ID exclusivo de data.offer.id |
|---|---|---|---|
| Starter | R$ 19,99 ao mês | CAKTO_FOUNDER_STARTER_CHECKOUT | CAKTO_FOUNDER_STARTER_ID |
| Mensal | R$ 49,49 ao mês | CAKTO_FOUNDER_MONTHLY_CHECKOUT | CAKTO_FOUNDER_MONTHLY_ID |
| Anual | R$ 494,99 ao ano | CAKTO_FOUNDER_YEARLY_CHECKOUT | CAKTO_FOUNDER_YEARLY_ID |

Use variáveis de servidor na Vercel. Mantenha CAKTO_FOUNDERS_ENABLED=false até validar. Preserve CAKTO_WEBHOOK_SECRET, Firebase Admin, os três NEXT_PUBLIC_CHECKOUT_* e os CAKTO_*_IDS normais. Não misture os IDs das ofertas com os dos produtos. Mantenha os IDs promocionais depois do encerramento para identificar renovações e estornos.

## Validação e lançamento

1. Teste em ambiente isolado com Firestore, credenciais, ofertas e webhook próprios. Preview ligado ao Firebase de produção compartilha o contador e os acessos reais. Não use pagamentos de teste nesse banco.
2. Confira no painel da Cakto o destino /api/webhook/cakto no domínio da aplicação e o segredo. Confirme que o payload envia data.offer.id, data.id, data.customer.email e, em assinaturas, data.subscription.id. Confira preço, recorrência, moeda e renovação das três ofertas. Se o formato divergir, deixe a campanha desligada.
3. Ative CAKTO_FOUNDERS_ENABLED=true e faça novo deploy no ambiente de teste. GET /api/founders deve retornar enabled e available verdadeiros antes das vendas. Valide seleção, login, preço, pagamento aprovado, selo, repetição do evento e cancelamento. O cliente deve pagar com o mesmo e-mail. Teste o retorno aos preços normais.
4. Configure também os limites e a desativação de novas vendas na Cakto. Links estáticos já entregues podem ser reutilizados, inclusive após expirar uma reserva. O limite agregado do aplicativo não bloqueia uma cobrança externa. Não configure 100 vagas independentes por oferta esperando um limite total de 100. Se for necessário bloquear toda venda excedente antes da cobrança, confirme com a Cakto um limite global ou checkout individual com expiração antes de abrir.
5. Após validação, faça o deploy em produção com as variáveis de produção e o flag true. Para pausar, desligue novas vendas das ofertas na Cakto sem interromper assinaturas existentes, troque o flag para false e faça novo deploy.

## Operação

O documento privado billing_campaigns/founders_v1 é mantido pelo Admin SDK. Uma reserva no checkout dura 15 minutos. O contador, atualizado na tela a cada minuto, considera os primeiros 100 compradores únicos com purchase_approved aceito, na ordem de processamento. Reservas ajudam a limitar a distribuição de links e não garantem lugar contra pagamentos externos ou atrasados. Renovações não contam de novo. Cancelamentos e estornos encerram o benefício sem reabrir vagas. Pagamentos sem conta podem seguir o resgate por e-mail existente.

Acompanhe payment_events no Firestore. Se founderResult for review, confira a compra diretamente na Cakto e resolva a divergência com o cliente. Uma aprovação excedente mantém o plano pago, sem criar a vaga 101. Não há estorno automático nem alteração de preço de uma assinatura existente. Verifique também eventos unmatched e pending_claim.

## Testes locais

Compile tests/founders.test.ts com TypeScript em CommonJS, target ES2019, esModuleInterop e skipLibCheck, usando uma pasta temporária de saída. Execute node --test no arquivo compilado. Os testes são locais e não movimentam dinheiro.

## Renovações, trocas e conferência do valor

A renovação precisa corresponder à assinatura e ao plano da conta. Uma compra aprovada que substitui a assinatura encerra o vínculo anterior. O cancelamento, o estorno e o chargeback bloqueiam eventos posteriores da assinatura encerrada, mesmo sem o ID da oferta. O usuário continua contando entre os 100 fundadores históricos. O cancelamento na Cakto depende da integração abaixo.

No Firestore, confira o campo `priceAlert` dos documentos em `payment_events` e o aviso `[cakto] conferir valor de fundador` nos logs do servidor. Os valores são registrados em centavos. `missing_amount` indica valor ausente ou ilegível. `founder_price_mismatch` indica divergência de moeda ou de valor. Compare o pedido na Cakto antes de agir. O aviso não bloqueia o plano nem altera a cobrança.

O valor esperado é o preço anunciado do plano salvo na adesão. Para registros anteriores sem esse campo, usa-se o preço de fundador do catálogo. Comparamos o valor cobrado com esse preço, aceitando juros discriminados e eventual acréscimo de R$ 0,99 quando explícito em `charged_fees`. Não deduzimos `fees`, que inclui custos do vendedor. Para parcelamento inteligente, usamos o total informado em `smart_installment.plan_amount`.

Confira também eventos com resultado `mismatch` (assinatura ou plano divergente), `missing_id` (identificação insuficiente) ou `closed` (vínculo encerrado). Mantenha os IDs das ofertas configurados após encerrar a campanha.

## Cancelar a assinatura anterior após uma troca

1. Em [Integrações → Cakto API](https://app.cakto.com.br/dashboard/cakto-api), crie uma chave com `read orders`, `read subscriptions` e `write subscriptions`.
2. Configure `CAKTO_CLIENT_ID`, `CAKTO_CLIENT_SECRET` e `CAKTO_AUTO_CANCEL_PREVIOUS=true` na Vercel somente em Production e faça um novo deploy. Mantenha `CAKTO_WEBHOOK_SECRET` e os identificadores dos planos. Use o mesmo `CRON_SECRET` na Vercel e no GitHub Actions. Nunca use prefixo NEXT_PUBLIC nessas credenciais.
3. Confira o workflow **Conferir trocas de assinatura Cakto**. Ele chama a rota autenticada a cada meia hora e aceita execução manual. A execução manual também processa trocas reais pendentes.

A integração começa desligada. Só novas trocas entre planos pagos com `purchase_approved` geram tarefas, inclusive quando a compra é resgatada por código. Não varre assinaturas antigas. Renovações, compras do mesmo plano e reenvios não disparam cancelamento. Desativar a campanha de fundadores não desativa esta integração.

Após gravar a troca, o servidor consulta a Cakto e exige pedido de origem pago, nova assinatura ativa e mais recente, planos e e-mails correspondentes. Antes do cancelamento imediato e definitivo, confere novamente o vínculo da conta. A requisição é reservada uma única vez e o resultado é consultado na Cakto. Em caso de demora ou falha transitória, são feitas até três verificações no total. Após a reserva, mesmo se a resposta se perder, só são feitas consultas.

No Firestore, confira `cakto_switches`. O estado `done` indica encerramento confirmado, `pending` indica verificação pendente e `review` exige intervenção. Para `review`, há também um evento `cakto_switch_review` em `payment_events` e um erro nos logs da Vercel. Confira os IDs `previous` e `subscription` na Cakto, o titular e o pagamento antes de encerrar manualmente qualquer recorrência. Uma pendência pode deixar duas cobranças ativas. Para pausar o processamento, defina o sinalizador como `false` e faça novo deploy. Tarefas pendentes voltam a ser verificadas ao reativar.

## Confirmação e resgate de cobrança

Somente `purchase_approved` e `subscription_renewed` com `data.status=paid`, pedido e assinatura identificados podem liberar acesso. Uma autorização isolada não altera o plano. O processamento espera o webhook definitivo. Se ele não chegar, confira o pedido na Cakto antes de intervir. Reenvios do mesmo pedido não iniciam outro ciclo.

O código de resgate vale para o pedido e a assinatura identificados no envio. Códigos anteriores à atualização precisam ser solicitados novamente. Em caso de múltiplas compras abertas, vínculo divergente, assinatura ativa incompatível ou pendência antiga sem confirmação registrada, confira `payment_events` com `outcome=manual_review`. Verifique titular, pedidos e recorrências na Cakto antes de resolver. Os pedidos ficam preservados, sem cancelamento automático por ambiguidade.

A data de renovação informada pela Cakto tem prioridade. Sem ela, a interface estima um mês ou um ano de calendário conforme o plano, e o servidor omite avisos de cobrança estimada. O deploy não altera o histórico de assinaturas.

Publique também o arquivo `firestore.rules` pelo processo do Firebase para proteger as datas de cobrança. O deploy da Vercel, por si só, não publica as regras. Não há novas variáveis. Para executar o teste de integração local, use apenas o emulador em 127.0.0.1 com a variável FIRESTORE_EMULATOR_HOST configurada e rode `npx tsx --test tests/billing-emulator.test.ts`.
