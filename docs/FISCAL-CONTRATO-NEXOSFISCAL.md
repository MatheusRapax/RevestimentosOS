# Integração com o NexosFiscal — contrato e o que o ERP faz

**Fonte do contrato:** `../NexosFiscal/docs/AJUSTES_ERP.md` (itens A1 a A13), `API_REFERENCE.md` e `WEBHOOKS.md`.
**Branch:** `feat/fiscal-contrato-nexos`. **Onde:** `src/modules/fiscal/`.
Quando o contrato mudar, o NexosFiscal registra em `AJUSTES_ERP.md` e este doc é atualizado junto.

## Resumo por item

| Item | O que o ERP faz | Arquivo |
|---|---|---|
| A1 campos do payload | Envia `indicadorIe`/`ie` do cliente, `complemento`, `origem` em ICMS/PIS/COFINS, `gtin` válido, `desconto` (vDesc), `informacoesComplementares` e o **meio de pagamento real** | `nfe-payload.ts`, `fiscal.service.ts` |
| Dados da nota (2026-11-25) | `codigo` = SKU; `descricao` com marca, referência e lote/validade; `gtin` só com dígito verificador certo; complementares com pedido, vendedor e usuário (ver seção abaixo) | `nfe-payload.ts` |
| A2 validação rígida | Bloqueia CST/CSOSN que o serviço não emite (lista por CRT), avisa quando ST/DIFAL/IPI/FCP foram calculados mas não são transmitidos; mostra `erros[]` do 400 na revisão | `cst-suportados.ts` |
| A3 cancelamento | `POST /fiscal/documents/:id/cancel`; a nota segue autorizada com “cancelamento em andamento” até o webhook | `fiscal.service.ts` (`cancelarNota`) |
| A4 webhook | Evento sem efeito ou desconhecido responde 200 e não altera nada; `EventRejected` guarda o motivo por tipo | `nexos-status.ts` (`planejarWebhook`) |
| A7 reconciliação | Job a cada 5 min lê `GET /nfe?updatedSince=` e corrige o que o webhook perdeu; guarda série, número e ambiente | `fiscal-reconciliation.service.ts` |
| A9 status | `FAILED` vira rejeitada; `PENDING`/`PROCESSING`/`AWAITING_SEFAZ` ficam “em andamento” | `nexos-status.ts` (`mapearStatusNexos`) |
| A11 resiliência | `AWAITING_SEFAZ` = em andamento (nunca erro); `NFeDelayed` guarda o aviso; `POST /fiscal/documents/:id/retry` | `fiscal.service.ts` (`tentarNovamente`) |
| A12 dados no webhook | Guarda `Number`, `Series` e `Environment`; homologação aparece como “sem valor fiscal” | `nexos-status.ts` |
| A5 carta de correção, A6 inutilização | **Não implementados** (ver `FISCAL-PENDENCIAS.md`) | — |
| A8 perfil do emitente | Tratado à parte (`syncTenantFromProfile`) | — |
| A16 a A21 | Aviso de certificado, cadastro do webhook, certificado na revisão, reenvio sem criar empresa, troca de ambiente no serviço, `JWT_SECRET` obrigatória | seções abaixo |
| A23 dados opcionais | Telefone, e-mail e logo da loja; telefone/e-mail do cliente; `entrega` quando o pedido tem outro endereço; `cobranca` com os boletos como parcelas; `frete.volumes` | `nfe-a23.ts`, `fiscal.service.ts` |
| A22 série e numeração | Série e texto padrão do Perfil do Emitente no setup e na sincronização; numeração por ambiente e série e “Definir próximo número”; 409 de CNPJ repetido vira erro | `serie-numeracao.ts`, `fiscal.service.ts` |

## Campos novos no banco (`FiscalDocument`)

`environment`, `cancelEventId`, `cancelRequestedAt`, `cancelJustification`, `eventError`, `eventErrorType`,
`remoteStatus` (status bruto: AUTHORIZED, AWAITING_SEFAZ, FAILED…), `statusDetail`. Em `ClinicFiscalConfig`:
`lastReconciledAt`. Migrações aditivas `20261106010000_*` e `20261106120000_*`.

## Regras que valem a pena lembrar

- **O serviço é a fonte da verdade do status**, com três travas: nota cancelada não volta atrás; nota autorizada
  não é rebaixada por leitura atrasada; erro de comunicação (`AWAITING_SEFAZ`) nunca vira rejeição.
- **`totalCents` do pedido já inclui o frete** (`subtotal − desconto + frete`). O pagamento enviado é o total do
  pedido; somar o frete de novo (como era antes) fazia a nota divergir quando havia frete.
- **Pedido sem pagamento aprovado** vai como `SEM_PAGAMENTO` com valor total (o serviço recusa lista vazia) e
  gera aviso. Antes saía como PIX. O serviço gera `tPag 90` com `vPag 0.00` no XML (a SEFAZ-MA autorizou em
  homologação), então mandar o valor total está certo.
- **Soma dos pagamentos × total da nota:** menor só avisa (a SEFAZ-MA autorizou PIX de 50,00 numa nota de
  100,00); **maior é erro** no serviço, e o ERP já bloqueia antes (pré-flight, campo `pagamento`).
- **CST padrão sem regra cadastrada:** Simples (CRT 1/2) usa `102`; Regime Normal usa `00`. O `00` para Simples é
  recusado pelo serviço.
- **Webhook:** em produção, `FISCAL_WEBHOOK_SECRET` é obrigatório e não pode ser o valor de exemplo (responde 503).
  A assinatura é comparada em tempo constante.

## Confirmado pelo NexosFiscal (2026-11-06)

- `valorUnitario` pode continuar com 2 casas: o XML recalcula o unitário (até 10 casas) a partir do total e da
  quantidade; o aviso falso de arredondamento em m² foi corrigido no serviço.
- `GET /nfe/{id}/events` devolve lista simples; `GET /nfe/events` devolve `{ data: [...] }` paginado; com o evento
  pendente, `cStat` e `motivo` são sempre nulos. O job de reconciliação aceita os dois formatos.
- `GET /nfe`: `pageSize` máximo 100 (o ERP usa 50); `updatedSince` é inclusivo (o ERP relê 2 min antes do cursor).
- `NFeCanceled`, `NFeCorrection` e `EventRejected` também trazem `Number`, `Series` e `Environment`.
- ST, redução de base, DIFAL, IPI e FCP: sem previsão; não bloqueiam o cliente atual (Simples Nacional, CSOSN 102).

## Alerta de vencimento do certificado (A16)

- **Webhook `CertificateExpiring`:** tratado em `FiscalService.handleWebhook`; o evento é da empresa, não de uma nota, então
  não tem `externalId`. Acha a loja por `ClinicFiscalConfig.nexosTenantId`. O serviço envia os campos em **PascalCase**
  (`TenantId`, `NotAfter`...); o ERP aceita também camelCase.
- **O que é guardado:** só `certificateNotAfter` e `certificateAlertAt`. Dias e nível são **recalculados ao mostrar**, com as
  mesmas faixas do serviço (`warning` 16 a 60 dias, `critical` 1 a 15, `expired` 0 ou menos), porque o aviso chega no máximo
  1x por semana e um número gravado ficaria errado. Regras em `services/certificado-alerta.ts`.
- **Onde aparece:** faixa no topo de todas as telas para quem tem `fiscal.config` (`GET /fiscal/certificate-alert`, sem
  consultar a SEFAZ). Só o aviso `warning` pode ser dispensado, até recarregar a página.
- **Como some:** enviar certificado novo limpa o aviso. `GET /fiscal/status` usa `certificado.daysLeft`/`level` e grava a
  validade real, então abrir a Configuração Fiscal corrige o aviso na hora.
- **Reentrega atrasada:** webhook com validade mais antiga que a guardada é ignorado (responde 200).
- **Limite:** o serviço só envia o evento se houver webhook cadastrado para o tenant (ver A17 abaixo) e, em produção, o
  ERP recusa o webhook sem `FISCAL_WEBHOOK_SECRET`. Sem isso, a faixa só aparece depois que alguém abre a Configuração Fiscal.

## Cadastro do webhook no serviço fiscal (A17)

- **O ERP cadastra sozinho:** `POST {FISCAL_MICROSERVICE_URL}/webhook` com a chave do tenant e
  `{ url: FISCAL_WEBHOOK_URL, secret: FISCAL_WEBHOOK_SECRET, eventType: 0 }`, em três momentos: ao **enviar o certificado**
  (tenant novo), a cada **Salvar** da Configuração Fiscal e pelo botão **Cadastrar webhook** do cartão "Avisos do serviço
  fiscal (webhook)". A chamada é idempotente no serviço (mesma URL e tipo atualiza o segredo).
- **URL de configuração, nunca fixa:** `FISCAL_WEBHOOK_URL` é o endereço público da rota `POST /fiscal/webhook` como o
  serviço a alcança. Sem ela, ou malformada, ou apontando para `localhost` em produção, o cadastro não é feito e o motivo vai
  para a tela. Produção sem segredo próprio também não cadastra (o ERP recusaria os eventos).
- **Falha aparece para o operador:** o último resultado fica em `ClinicFiscalConfig.webhookUrl/webhookRegisteredAt/webhookError`;
  salvar a configuração ou enviar o certificado mostra um aviso se o cadastro falhou, sem desfazer o resto. O cartão consulta
  `GET /webhook` do serviço e diz se o endereço deste ERP está **cadastrado e ativo**.
- Rotas do ERP: `GET /fiscal/webhook-config` (estado) e `POST /fiscal/webhook-config` (cadastrar), ambas com `fiscal.config`.
- Regras puras em `services/webhook-cadastro.ts`; o segredo é o mesmo resolvido pela rota que recebe os eventos.

## Certificado inválido barra a emissão (A18)

- O serviço devolve erro em `emitente.certificado` (sem certificado ativo, vencido, ilegível ou ainda não válido) no
  `/nfe/validate` e no `/nfe/emit` (400, sem criar nota). Perto do vencimento ou com CNPJ diferente, vem `warning`.
- Na **Revisão Fiscal** o erro aparece com a etiqueta **Certificado** e bloqueia o botão de emitir. Quem tem `fiscal.config`
  vê o botão **Enviar certificado novo**; quem não tem vê "Peça a quem cuida da configuração fiscal da loja para enviar um
  certificado digital novo." (antes recebia um botão que dava em "acesso restrito").
- Avisos que vêm junto com um 400 do `/nfe/emit` continuam avisos (antes viravam erro na tela).

## Reenviar o certificado não cria outra empresa (A19)

- **Loja que já tem `nexosTenantId` e `nexosApiKey`:** o envio do certificado **não chama `POST /tenants`**. Sincroniza o
  perfil (`PUT /tenants/{id}`, chave mestra, sem `environment`), envia o certificado com a **chave guardada**
  (`POST /certificate`; o novo vira o ativo) e recadastra o webhook. Tenant, chave e ambiente continuam os mesmos, e a
  numeração das notas não recomeça.
- **Chave guardada recusada (401):** erro para o operador ("O serviço fiscal não aceita mais a chave guardada desta
  loja (401)…"), sem recriar a empresa. A saída é o suporte gerar uma chave nova para o mesmo tenant.
- **Primeira vez:** cria o tenant (sempre em homologação), gera a chave e grava os dois **antes** de enviar o
  certificado. Senha errada ou arquivo recusado não perdem o tenant: o próximo envio cai no reenvio acima. Se uma
  tentativa criou o tenant e não chegou a gerar a chave, a próxima gera a chave para o mesmo tenant.
- CNPJ do perfil diferente do tenant, ou tenant que não existe mais no serviço: erro, nada é recriado.

## Taxa da maquininha e a nota fiscal (2026-12-18) — pendente do contador

- Taxa repassada ao cliente vira acréscimo no que ele paga (`Payment.acrescimoCents`, `Order.acrescimoPagamentoCents`).
- **Até o contador decidir**, a NF-e sai com o valor dos produtos: no `pagamento.formas` cada pagamento entra pelo valor
  do pedido que quita (bruto − acréscimo), e o acréscimo não vai como "outras despesas". Se o contador pedir o acréscimo
  na nota, ele entra como `vOutro` (outras despesas acessórias) e as formas passam a usar o bruto.

## Regras de PIS/COFINS da loja (2026-11-26)

- **Por que:** sem regra da loja, o motor usava a regra global do sistema (Simples: CST 08, 0%). As notas do sistema
  antigo da MOSAIC, usadas pelo contador, informam PIS CST 01 com 0,65% e COFINS CST 01 com 3,00% sobre o valor do item.
- **Onde:** cartão **PIS/COFINS da loja** na Configuração Fiscal, rotas `GET/POST /fiscal/regras-pis-cofins`,
  `PATCH /fiscal/regras-pis-cofins/:id` e `POST /fiscal/regras-pis-cofins/:id/encerrar` (todas com `fiscal.config`),
  sobre a tabela `RegraPisCofins` que já existia, com o `clinicId` da loja. **Sem migration nem seed:** a regra é
  cadastrada pela tela (o banco de produção tem dados).
- **Como vale:** no cálculo da nota (`TaxCalculatorService`), a regra da loja vigente para o regime (CRT) do emitente tem
  prioridade sobre a global; empate fica com a de vigência mais recente. A tela mostra o que vale hoje em cada regime e
  de onde vem (loja ou sistema). As regras globais só aparecem para consulta.
- **Validação:** CST só dos aceitos pelo serviço fiscal (01, 02, 04–09, 49, 99); alíquotas de 0 a 100 (até 4 casas);
  regime 1, 2 ou 3; vigência em dias inteiros no horário de Brasília (o fim vale o dia todo). Duas regras da loja
  vigentes ao mesmo tempo no mesmo regime são recusadas (409): encerre a anterior ou ajuste as datas.
- **Revisão da nota:** as alíquotas de PIS/COFINS aparecem para quem emite ("PIS 0,65% e COFINS 3% sobre o valor dos
  itens"); o CST fica nos detalhes fiscais (só com `fiscal.config`).
- Teste real (homologação, 2026-11-26): regra do Simples da loja (CST 01, PIS 0,65%, COFINS 3,00%) cadastrada pela rota
  da tela; NF-e nº 5, série 10, pedido #62, autorizada pela SEFAZ-MA com `PISAliq` CST 01 pPIS 0,6500 (vPIS 0,49 sobre
  76,00) e `COFINSAliq` CST 01 pCOFINS 3,0000 (vCOFINS 2,28).

## Logo, contatos, entrega, parcelas e volumes (A23)

Tudo opcional: sem o dado no cadastro ou no pedido, o campo não vai e a nota sai como antes. Nada fixo no código.

- **Telefone e e-mail da loja:** os do Perfil do Emitente; o que estiver vazio lá vem do **modelo de orçamento
  padrão** (`companyPhone`/`companyEmail`, só se válidos: telefone 10–11 dígitos, aceita +55). Vão no `POST /tenants`
  e no `PUT /tenants/{id}`; `null` (nunca preenchido e sem reserva) não vai; apagado no perfil, sem reserva, vai `""`.
- **Logo da loja (sem campo novo):** vale o `Clinic.logoUrl`; se vazio, o `companyLogo` do modelo de orçamento padrão
  (data URI em base64, URL http(s) ou arquivo da pasta de uploads). O ERP envia por `PUT /tenants/{id}/logo`
  (multipart, campo `file`, chave mestra) **no setup** (e no reenvio do certificado) e **sempre que o logo muda**:
  quando o super admin troca o logo da loja e quando o modelo de orçamento padrão é criado, alterado, trocado ou
  excluído (os contatos são reenviados junto). Só reenvia se a imagem mudou (hash em `ClinicFiscalConfig.logoHash`).
  Sem logo na loja: `DELETE`, mas só se foi o ERP que enviou (um logo cadastrado direto no serviço não é apagado).
- **Recusa do logo aparece na tela:** formato, tamanho ou arquivo corrompido ficam em `ClinicFiscalConfig.logoErro` e
  aparecem no cartão **Logo da loja no DANFE** da Configuração Fiscal (com o botão **Enviar de novo**,
  `POST /fiscal/logo/sincronizar`); a tela do modelo de orçamento e a da loja (admin) mostram o aviso na hora de salvar.
  A sincronização nunca derruba o setup nem o salvamento.
- **Série do perfil (correção do A22):** a série só vai ao serviço depois que alguém a escolhe no Perfil do Emitente
  (`FiscalProfile.serieNfeDefinida`, coluna nova com padrão `false`). O padrão 1 da coluna, que nunca foi escolhido por
  ninguém, sobrescreveria a série que a loja tem no serviço (a MOSAIC usa a 10). Enquanto não for escolhida, a tela
  mostra vazio e vale a do serviço. A migration é só aditiva: nenhuma linha existente é alterada (o ERP roda em produção
  com dados reais).
- **Destinatário:** `telefone` (só dígitos, 6 a 14) e `email` do cadastro do cliente, só quando válidos.
- **Entrega:** o pedido guarda um endereço de entrega estruturado (`Order.entregaEndereco`, cartão **Dados da nota
  fiscal** no pedido, `PATCH /orders/:id/dados-da-nota`). Vai `entrega { endereco }` só quando é diferente do endereço
  do cliente. `cnpjCpf`/`nome`/`ie` só quando quem recebe é outra pessoa; com o próprio cliente contribuinte o serviço
  usa a IE dele (cStat 176). Endereço incompleto (sem IBGE, UF, CEP…) barra no pré-flight.
- **Cobrança (venda a prazo):** os **boletos** do pedido (não cancelados) são as parcelas. `numeroFatura` = número do
  pedido; `valorOriginal` = `valorLiquido` = soma das parcelas; `desconto` 0 (o desconto do pedido já está nos itens);
  `parcelas [{ vencimento, valor }]` em ordem de vencimento, **sem número** (o serviço numera 001, 002…; cStat 852). A
  forma de pagamento vira `BOLETO` (a prazo). Parcela vencida barra no pré-flight. Para gerar os boletos em parcelas:
  `POST /finance/invoices { orderId, parcelas: [{ dueDate, amountCents }] }`, com soma igual ao total, vencimentos em
  ordem e a partir de hoje. O ERP só tem boleto como meio a prazo (não há duplicata nem crediário no cadastro).
- **Venda a prazo pode emitir antes do pagamento:** pedido em "Criado" ou "Aguardando pagamento" com boletos gerados
  passa no pré-flight; sem boletos, continua bloqueado.
- **Volumes:** o pedido guarda quantidade, espécie, marca e pesos (`Order.volumes*`, `pesoBrutoKg`, `pesoLiquidoKg`).
  `frete.volumes` só vai com quantidade ou espécie.
- **Não enviados:** `frete.transportadora` (o ERP não tem cadastro de transportadora para pedidos) e
  `itens[].valorAproximadoTributos` (o ERP não tem a tabela do IBPT).
- Teste real (homologação, 2026-11-25): NF-e nº 4, série 10, pedido #63, autorizada pela SEFAZ-MA com duas duplicatas
  (001 e 002), entrega em outro endereço com a IE do cliente, volumes, telefone do emitente e do destinatário e e-mail do
  destinatário; DANFE com logo, fatura/duplicatas, local de entrega e volumes.

## Dados de cada item e informações complementares (2026-11-25)

Só dados; o contrato com o serviço não mudou.

- **`informacoesComplementares`:** `Pedido: <número> - Vendedor: <código>-<nome> - Usuário: <quem emitiu>` e, depois de
  ` | `, as observações do pedido. O número vem do pedido; o vendedor é o do pedido, com o **código dele na loja**
  (`ClinicUser.codigo`, coluna Código em Administração › Usuários; sem código sai só o nome); o usuário é quem está logado
  ao validar/emitir. Limite do ERP: 2000 caracteres, cortando o final das observações, nunca o cabeçalho. O serviço ainda
  põe o texto padrão da loja (A22) na frente.
- **`descricao` (xProd):** nome do produto e, quando existirem, ` / MARCA: <marca>`, ` / REF.: <referência do fornecedor>`
  (`Product.supplierCode`) e, se o item tem lote controlado (número diferente de `PADRAO`, o lote criado quando a entrada
  não informa lote), ` / LOTE: <número>` e ` / VAL.: dd/mm/aaaa`. Até 120 caracteres, cortando o final.
- **`gtin` (cEAN):** o primeiro GTIN válido entre `Product.gtin` e `Product.barcode`: só dígitos (espaços são ignorados),
  8, 12, 13 ou 14 posições, não zerado e com o dígito verificador certo. Nenhum válido: o campo não vai e o serviço usa
  "SEM GTIN". Limite: a SEFAZ também confere o GTIN no Cadastro Centralizado (CCG); um número com dígito certo, mas não
  cadastrado, ainda pode ser recusado.
- **`codigo` (cProd):** o SKU do produto (até 60). Sem SKU: os 8 primeiros caracteres do id e aviso na revisão para
  cadastrar o SKU. Nunca o UUID inteiro.
- Teste real (homologação, 2026-11-25): NF-e nº 26, série 1, autorizada pela SEFAZ-MA com os quatro campos.

## Série, texto padrão e numeração por loja (A22)

- **Dados da loja, nunca fixos no código:** o Perfil do Emitente tem a **Série da NF-e** (`FiscalProfile.serieNfe`,
  0 a 889) e o **Texto padrão das informações complementares** (`FiscalProfile.informacoesComplementaresPadrao`, até
  1000 caracteres). O serviço põe o texto no começo do `infCpl` de toda nota, antes das observações do pedido.
- **Envio:** `serieNfe` e `informacoesComplementaresPadrao` vão no `POST /tenants` do setup e no `PUT /tenants/{id}` da
  sincronização (ao salvar o perfil e no reenvio do certificado). Texto nunca preenchido no ERP (`null`) não é enviado,
  para não apagar um texto cadastrado direto no serviço; texto apagado na tela vai como `""` e limpa no serviço.
- **Numeração:** cartão **Numeração da NF-e** na Configuração Fiscal. `GET /fiscal/numeracao` lê `numeracao[]` (último e
  próximo número por ambiente e série) de `GET /tenants/{id}`; `PUT /fiscal/numeracao`
  `{ environment, serie, proximoNumero }` chama `PUT /tenants/{id}/numeracao` com a chave mestra. Número igual ou menor
  que um já usado: o serviço responde **409** e a mensagem dele aparece na tela. As duas rotas exigem `fiscal.config`;
  o ERP valida ambiente, série (0 a 889) e número (1 a 999999999) antes de chamar o serviço. Aviso na tela quando a
  série no serviço difere da do perfil, e quando o serviço ainda não informa a numeração.
- **CNPJ repetido:** `POST /tenants` com CNPJ já cadastrado responde **409** com `tenantId`. O ERP mostra o erro ao
  operador ("já tem uma empresa com este CNPJ (cadastro …)") e **não** liga a loja a esse cadastro sozinho; nem a chave
  nem o certificado são enviados. Com o A19, loja com cadastro nunca chega a chamar o `POST`.
- O tenant continua sendo criado sempre em homologação, sem `confirmarProducao`.
- Regras puras em `services/serie-numeracao.ts`; testes em `serie-numeracao.spec.ts`.

## Ambiente: homologação ou produção (A20)

- **O tenant nasce sempre em homologação** (`POST /tenants` com `environment: 'homologacao'`).
- **Trocar o ambiente na Configuração Fiscal muda o tenant no serviço:** `PUT /tenants/{id}` com a chave mestra e
  `{ environment: 'producao', confirmarProducao: true }` (ou `{ environment: 'homologacao' }` para voltar). A troca local
  só é gravada se o serviço responder 2xx; recusa ou serviço fora do ar viram erro na tela e nada muda.
- **Antes de passar para produção:** `FISCAL_ALLOW_PRODUCTION=true` no servidor (trava mantida), a loja precisa ter
  empresa no serviço e ao menos uma nota de **homologação autorizada**. A tela pede confirmação.
- **Ambiente de cada nota vem do serviço:** depois do `POST /nfe/emit`, o ERP lê `environment` em `GET /nfe/{id}`
  (também no caso de nota que já existia). Se a consulta falhar, o campo fica vazio e o webhook ou a reconciliação
  preenchem. A configuração local não é mais usada para isso.

## Variáveis de ambiente

| Variável | Função | Padrão |
|---|---|---|
| `FISCAL_WEBHOOK_SECRET` | Segredo HMAC do webhook (obrigatório em produção) | — |
| `FISCAL_WEBHOOK_URL` | Endereço público da rota `POST /fiscal/webhook`, cadastrado no serviço (A17) | — (sem ela, nada é cadastrado) |
| `FISCAL_RECONCILE_ENABLED` | `false` desliga o job de reconciliação | ligado |
| `FISCAL_RECONCILE_INTERVAL_MS` | Intervalo do job | 300000 (5 min) |
| `FISCAL_ALLOW_PRODUCTION` | Libera emissão em produção (sem ela, só homologação) | bloqueado |
| `JWT_SECRET` | Assina o login. Com `NODE_ENV=production`, o backend **não sobe** vazia ou com valor de exemplo (A21) | — (obrigatória) |
| `JWT_EXPIRES_IN` | Validade do token de login | 8h |

O `docker-compose.prod.yml` repassa todas as variáveis acima ao contêiner (A21). No Coolify, só chegam ao backend as
que estão listadas em `environment:` do compose; `JWT_SECRET` é obrigatória (`${JWT_SECRET:?…}`) e o deploy falha sem ela.

## Como testar (homologação)

- `POST /fiscal/validate/:orderId` valida a nota sem emitir (dry-run).
- `POST /fiscal/reconcile` roda a reconciliação da loja na hora.
- Nada aqui altera o ambiente do tenant nem usa produção.
