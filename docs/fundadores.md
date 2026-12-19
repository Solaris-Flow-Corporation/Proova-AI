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
