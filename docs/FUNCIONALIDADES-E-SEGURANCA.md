# Funcionalidades e proteções do RevestimentosOS

Inventário **vivo** do que o sistema faz e de tudo que ele protege. É a fonte para a apresentação em
PowerPoint: nada que existe pode ficar de fora. **Toda feature ou proteção nova entra aqui no mesmo trabalho
em que é implementada** (junto com o Manual do Operador e, quando couber, um doc próprio).

Atualizado em: 2026-11-10 · Versão na `main`: 1.22.0 · Detalhes do manual: tela **Ajuda** do sistema.

**Legenda de status**
- ✅ **No ar** — já está na `main` (1.22.0).
- 🟡 **Pronto, aguardando merge** — implementado e testado em branch; entra na próxima versão.
- 🔜 **Planejado** — combinado, ainda não implementado (ver `docs/FISCAL-PENDENCIAS.md`).

---

## 1. Visão geral

ERP para **lojas de revestimentos** (porcelanato, argamassa, rejunte etc.): orçamento → pedido → pagamento →
separação → entrega → nota fiscal, com estoque, compras, financeiro, comissões e administração multiloja.
Cada loja (tenant) tem seus dados isolados, seus usuários, seus papéis e os módulos que contratou.

---

## 2. Funcionalidades por área

### Comercial
| Funcionalidade | O que entrega | Status |
|---|---|---|
| Clientes | Cadastro com CPF/CNPJ, endereço (rua, número, complemento, bairro) e código IBGE; base da tributação; o mesmo formulário serve a página de Clientes, a revisão fiscal e o orçamento | ✅ |
| Orçamento só vira pedido com cliente completo | Aprovar e converter exigem CPF/CNPJ, CEP, rua, número (ou S/N), bairro, cidade e UF (o servidor recusa com `CLIENTE_INCOMPLETO`); a tela oferece completar o cadastro ou associar a um cliente já cadastrado (`PATCH /quotes/:id/cliente`, permissão de editar orçamento, só cliente ativo da mesma loja, registrado no histórico) e repete a ação sozinha | 🟡 |
| Corrigir cliente na revisão fiscal | "Editar Cliente" abre o cadastro do cliente do pedido por cima da revisão, com os campos dos erros em vermelho e foco no primeiro; ao salvar, refaz a validação da nota; sem permissão de editar cliente o botão fica desabilitado com o aviso | 🟡 |
| Arquitetos | Cadastro de parceiros (base da comissão), com Conta / PIX para pagar a comissão e tela "Ver" (somente leitura, botão Copiar) além do Editar | ✅ |
| Orçamentos | Itens por m² convertidos em caixas, atualizar preços, ambientes de venda, templates | ✅ |
| PDF com nome do orçamento | Baixar PDF salva de verdade (no celular também) com o nome editável, que vem "Orçamento Nº - Cliente"; Compartilhar no celular; impressão, recibo e romaneio sugerem o mesmo padrão ao salvar como PDF | 🟡 |
| Orçamento — duplicar item | Copia um item da linha com um clique | ✅ |
| Orçamento — produto avulso no catálogo | Cria o produto real já na hora de orçar | ✅ |
| Orçamento — ocultar desconto na impressão | O cliente vê o preço final sem o desconto por item | ✅ |
| Orçamento — recálculo de markup | Preço acompanha mudança de markup | ✅ |
| Pedidos | Conversão do orçamento, pagamentos, separação, retirada/entrega | ✅ |
| Cada vendedor vê só as suas vendas | Orçamentos, pedidos, entregas, notas fiscais, avarias, painel e resumo do cliente mostram só o que o vendedor fez; a permissão “Ver as vendas de todos os vendedores” libera a equipe inteira | ✅ |
| Transferir vendas entre vendedores | Passa orçamento e pedido (juntos) de um vendedor para outro, um a um ou o lote de um vendedor que saiu, com motivo, histórico e aviso quando a comissão de mês anterior muda de mãos (`docs/TRANSFERENCIA-DE-VENDAS.md`) | ✅ |
| Conta-corrente do cliente e boleto | Saldo do cliente e geração de boleto só para pedido não pago | ✅ |
| Catálogo de produtos (consulta de vendas) | Consulta para o vendedor, com preço por m², sem expor custo | ✅ |
| Filtro “com estoque” | No catálogo (“Só com estoque”, aplica na hora) e na visão geral do Estoque (“Com estoque”): só produtos com saldo disponível, já descontadas as reservas; filtrado no banco, com paginação e total corretos (`docs/FILTRO-COM-ESTOQUE.md`) | ✅ |
| Promoções | Campanhas por produto com status e regra para promoções sobrepostas | ✅ |

### Nota fiscal (NF-e)
| Funcionalidade | O que entrega | Status |
|---|---|---|
| Emissão com Revisão Fiscal | Conferência antes de ir para a SEFAZ; status atualiza sozinho; XML e DANFE (PDF) | ✅ |
| Perfil do Emitente por CNPJ | Lupa preenche razão social, endereço e IBGE a partir do CNPJ | ✅ |
| Certificado digital A1 | Instalação pela tela e selo “Certificado instalado” | ✅ |
| Perfil do Emitente como fonte da verdade | O cadastro fiscal da loja define o emitente; sincroniza com o serviço fiscal ao salvar | ✅ |
| Conferência do certificado (SEFAZ) | Validade com dias restantes, CNPJ do certificado × emitente e alcance da SEFAZ, com alertas | ✅ |
| Aviso de vencimento do certificado | Faixa no topo de todas as telas para quem cuida da configuração fiscal, a partir de 60 dias do vencimento; vencido avisa que nenhuma nota será emitida | ✅ |
| Revisão em linguagem simples | Tipo de operação, impostos em reais, etiquetas Cliente/Produto/Empresa; códigos só em “detalhes fiscais” | ✅ |
| Seletor de NCM | Atalhos de revestimento, busca na tabela oficial e conferência do número digitado | ✅ |
| Cálculo automático de CFOP e impostos | Dentro/fora do estado e consumidor final decididos pelo cadastro, sem perguntar ao operador | ✅ |
| Cancelamento de NF-e pela tela | Justificativa de 15 a 255 caracteres; fica “cancelamento em andamento” até a SEFAZ confirmar; recusa por prazo mostra o motivo e a nota segue valendo | ✅ |
| Nota que não se perde (SEFAZ fora do ar) | “Aguardando a SEFAZ” em andamento, emissão retomada sozinha, botão “Tentar novamente” | ✅ |
| Conferência automática com o serviço fiscal | A cada 5 min o ERP confere o status das notas e corrige qualquer atualização perdida | ✅ |
| Nota fiel ao pedido | Desconto, frete, observações, forma de pagamento real, origem do produto e IE do cliente vão na nota | ✅ |
| Selo “Homologação — sem valor fiscal” | Nota de teste identificada na tela, com série e número guardados | ✅ |
| NF-e oficial depois da homologação | Uma nota viva por pedido em cada ambiente: em produção o pedido com nota de homologação mostra “Emitir NF-e oficial”; a oficial ganha registro próprio (documentId e ambiente do retorno) e a de teste continua guardada; recusada permite emitir de novo | ✅ |
| Nota de teste não é sobrescrita | Emissão, falha, webhook e conferência automática acham a nota pelo documentId: o retorno da oficial nunca cai na de homologação e uma falha nunca marca como recusada uma nota autorizada | ✅ |
| Carta de correção, inutilização, contingência, NFC-e, ST | Recursos de ERP fiscal completo | 🔜 |

### Estoque & Logística
| Funcionalidade | O que entrega | Status |
|---|---|---|
| Visão geral do estoque, lotes e reservas | Saldo, alocação por lote e reserva por pedido | ✅ |
| Produtos com custo médio móvel | Custo atualizado a cada entrada (`docs/CUSTO-MEDIO-ESTOQUE.md`) | ✅ |
| Preço de venda por markup | Marca > categoria > global (`docs/PRECIFICACAO-MARKUP.md`). O formulário de produto usa o markup global da loja (antes mostrava 40% fixo e divergia do catálogo) | ✅ |
| Movimentações e entrada por nota | Importa a nota do fornecedor, aponta divergência, lança itens. Acha o produto por EAN ou código do fornecedor; nota em M² vira caixas com o custo da caixa = custo do m² × m²/caixa (sem multiplicar duas vezes); NCM, CEST e origem da nota preenchem o que o produto não tem ("Substituir" troca os já cadastrados); não grava preço de venda | ✅ |
| Escolha do custo na entrada (nota × cadastro) | Custo da nota mais de 1% diferente do cadastrado: o gestor escolhe manter o do sistema, usar o da nota ou a média ponderada, vendo custo da caixa e do m² e o preço de venda resultante. Só Gerente/Administrador, ou liberação com e-mail e senha do supervisor; escolha gravada no item da entrada (`costDecision`, `previousCostCents`), nas observações e na auditoria | ✅ |
| Entrada de estoque direto por produto | Entrada sem passar pela nota | ✅ |
| Avarias / RMA | Ocorrência, tratativa com o fornecedor, resolução ou reembolso | ✅ |
| Expedição / Entregas | Romaneio, status automático de entrega | ✅ |
| Importação de planilha de fornecedor | Mapeamento de colunas aprendido por fornecedor (Super Admin: “Mapping Cache IA”) | ✅ |

### Compras
| Funcionalidade | O que entrega | Status |
|---|---|---|
| Fornecedores | Cadastro e histórico | ✅ |
| Pedidos de compra | Criar, enviar, confirmar e gerar a entrada de estoque | ✅ |

### Financeiro
| Funcionalidade | O que entrega | Status |
|---|---|---|
| Dashboard financeiro | Faturamento e visão geral | ✅ |
| Contas a pagar | Despesas, vencimento, pagamento e atalho por compra | ✅ |
| Notas de serviço (tomadas) | Registro de notas de serviço recebidas | ✅ |
| Comissões | Regras por arquiteto/vendedor e relatórios | ✅ |

### Administração (por loja)
| Funcionalidade | O que entrega | Status |
|---|---|---|
| Usuários | Criar usuários, atribuir papel | ✅ |
| Papéis e acessos | Permissões por papel (Administrador, Gerente, Estoquista, Vendedor) e papéis próprios | ✅ |
| Permissões em linguagem de loja | Áreas com explicação, nome claro, o que cada permissão libera, tela que abre, etiqueta “Sensível”, busca e marcar/limpar por área; as antigas de clínica e as sem efeito ficam recolhidas | ✅ |
| Configurações globais | Taxa de entrega padrão e valores iniciais | ✅ |
| Auditoria | Histórico somente leitura de quem fez o quê | ✅ |
| Templates de orçamento e ambientes de venda | Padronização do orçamento | ✅ |
| Marcas, categorias e markup | Precificação com prioridade e recálculo dos produtos | ✅ |
| Regras de comissão | Percentuais por perfil | ✅ |
| Configuração fiscal da loja | Perfil, certificado, ambiente e regras de emissão | ✅ |
| Desativar/reativar usuário | Bloqueio efetivo de acesso | 🔜 (implementação parcial guardada, falta tela e testes) |

### Super Admin (plataforma)
Painel separado: **Lojas (tenants)**, **Usuários**, **Auditoria global**, **Papéis e permissões**,
**Mapping Cache IA** e **Fiscal (Global)** — para quem opera a plataforma, não a loja.

### Experiência de uso
| Funcionalidade | O que entrega | Status |
|---|---|---|
| Manual do Operador (tela Ajuda) | Passo a passo por módulo, busca e navegação lateral | ✅ |
| Novidades de versão | Janela “Novidades da Versão” na primeira entrada após cada versão nova | ✅ |
| Sessão que não cai no meio do trabalho | Renovação enquanto há uso; se expirar, login em janela sem perder a tela | ✅ |
| Exportação para Excel | Listas exportáveis (ex.: Pedidos) | ✅ |
| Responsividade | Telas ajustadas para tela pequena | ✅ |

---

## 3. Segurança e proteções

### 3.1 Acesso e isolamento
| Proteção | Como funciona | Status |
|---|---|---|
| Login com senha criptografada | Senhas guardadas com hash `bcrypt`, nunca em texto | ✅ |
| Segredo do login obrigatório em produção | Com `NODE_ENV=production` o backend não sobe com `JWT_SECRET` vazia ou de exemplo; o compose de produção exige a variável | ✅ |
| Token com validade e renovação | JWT de 8 h; renovado enquanto o usuário usa; reautenticação em janela (`docs/SESSAO-RENOVACAO-TOKEN.md`) | ✅ |
| Isolamento entre lojas (multiloja) | `TenantGuard` resolve a loja e confirma que o usuário pertence a ela antes de qualquer dado | ✅ |
| Permissões por papel | `PermissionsGuard` exige a permissão da ação; sem ela, “Acesso Restrito” | ✅ |
| Módulos por loja | `ModuleGuard`: a loja só acessa o que contratou (vendas, estoque, compras, financeiro, RMA, entregas, promoções, arquitetos, admin) | ✅ |
| Área Super Admin protegida | `SuperAdminGuard` separa operação da plataforma da operação da loja | ✅ |
| Usuário não altera o próprio papel | Evita elevar o próprio acesso | ✅ |
| Catálogo de permissões com teste | Toda permissão nova precisa de texto claro (o teste falha sem ele); permissão ativa não pode usar termo de clínica | ✅ |
| Venda de outro vendedor não abre | Acessar orçamento, pedido, entrega ou nota de outro vendedor pelo endereço direto responde “não encontrado”, em todas as ações (ver, editar, aprovar, converter, cancelar) | ✅ |
| Transferência de vendas só com permissão e com rastro | Exige `sales.transfer`; destino precisa ser usuário ativo com acesso a vendas; motivo obrigatório; tudo numa transação; histórico (`SalesTransfer`) e registro no orçamento; mês anterior exige confirmação | ✅ |
| Permissões sensíveis sinalizadas | Dinheiro, estoque, nota fiscal, acessos e exclusões aparecem marcados na hora de dar acesso | ✅ |

### 3.2 Rastreabilidade
| Proteção | Como funciona | Status |
|---|---|---|
| Auditoria de ações | `AuditInterceptor` registra operações bem-sucedidas (quem, quando, o quê, dados enviados) | ✅ |
| Log enxuto em produção | Requisições só são logadas fora de produção | ✅ |

### 3.3 Entrada de dados e rede
| Proteção | Como funciona | Status |
|---|---|---|
| Validação estrita de entrada | `ValidationPipe` com `whitelist` e `forbidNonWhitelisted`: campo desconhecido é recusado | ✅ |
| CORS restrito | Só as origens do sistema podem chamar a API | ✅ |
| Webhook fiscal assinado | `POST /fiscal/webhook` valida assinatura HMAC-SHA256 do corpo bruto | ✅ — **atenção:** ver pendência abaixo |

### 3.4 Emissão fiscal — proteções
| Proteção | Como funciona | Status |
|---|---|---|
| **Trava de homologação** | Nenhuma nota com valor fiscal sai fora de homologação: `FISCAL_ALLOW_PRODUCTION` ausente = bloqueado, aplicada em salvar configuração, emitir e setup | ✅ |
| Pré-flight antes de emitir | Valida pedido, emitente, cliente, itens e totais antes de qualquer chamada externa | ✅ |
| Perfil do emitente completo | Sem CRT, endereço ou IBGE coerente com a UF, o setup e a sincronização são recusados | ✅ |
| Sem valores padrão silenciosos | Nada de CRT “3”, UF “SP” ou município de São Paulo assumidos; falta de dado = bloqueio com instrução | ✅ |
| Divergência de CNPJ barrada | Se o CNPJ do perfil não bate com o do tenant fiscal, nada é alterado; avisa que é preciso recriar | ✅ |
| Divergência formulário × perfil barrada | Setup do certificado que contradiz o perfil é recusado | ✅ |
| Alertas de certificado | Vencido, a vencer, ilegível, ainda não válido, CNPJ diferente do emitente ou ambiente que não é homologação | ✅ |
| Avisos de cadastro suspeito | IE “ISENTO” para quem vende mercadoria; logradouro com “/” | ✅ |
| Operação nunca escolhida à mão | Dentro/fora do estado vem do cadastro; o operador não consegue forçar CFOP errado | ✅ |
| Produto só com NCM e origem | Origem sem valor padrão, para não errar imposto por omissão | ✅ |
| Códigos fiscais só para quem tem permissão | “Ver detalhes fiscais” exige `fiscal.config` | ✅ |
| Deduplicação de emissão | O serviço fiscal deduplica por pedido; reenvio não gera segunda nota | ✅ |
| Regras de PIS/COFINS da loja | Cartão na Configuração Fiscal para cadastrar CST e alíquotas de PIS/COFINS com vigência (listar, criar, editar, encerrar); a regra da loja vale sobre a do sistema e aparece na revisão da nota | 🟡 |
| Taxas da maquininha | Taxa por forma de pagamento e por número de parcelas no crédito, repassada ao cliente (acréscimo calculado para a loja receber o valor cheio) ou absorvida pela loja; o pagamento guarda bruto, taxa, acréscimo e líquido; painel financeiro com taxas e receita líquida; configuração em Financeiro › Taxas da Maquininha (ou Configurações Globais) | 🟡 |
| Venda a prazo em parcelas | “Gerar boletos (a prazo)” no pedido: parcelas com vencimentos e valores ajustáveis; cada boleto sai na nota como duplicata (001, 002…) e o pedido com boletos já pode emitir | 🟡 |
| Entrega e volumes na nota | Cartão “Dados da nota fiscal” no pedido: entrega em outro endereço (com o recebedor, se for outra pessoa) e volumes; vão na NF-e | 🟡 |
| Logo e contatos da loja na nota | O logo que a loja já tem (ou o do modelo de orçamento padrão) vai sozinho para o DANFE no setup e sempre que é trocado; telefone e e-mail do Perfil do Emitente (ou do modelo); recusa da imagem aparece na tela; telefone e e-mail do cliente também vão | 🟡 |
| Nota com pedido, vendedor e produto completos | Informações complementares com “Pedido – Vendedor (código-nome) – Usuário” antes das observações; item com o SKU, descrição com marca, referência e lote/validade (até 120 caracteres) | 🟡 |
| Código do vendedor na loja | Coluna Código em Usuários (único por loja), usado na nota fiscal | 🟡 |
| Série, texto padrão e numeração da NF-e | Série (0 a 889) e texto padrão das informações complementares no Perfil do Emitente, enviados ao serviço fiscal; cartão com o último e o próximo número por ambiente e série e a ação “Definir próximo número” (para continuar a numeração de outro sistema) | 🟡 |
| Certificado novo não cria outra empresa | Reenviar ou renovar o A1 troca o certificado do cadastro fiscal que a loja já tem (mesma numeração); chave recusada vira erro na tela, sem recriar nada | ✅ |
| Produção muda também no serviço fiscal | Trocar o ambiente na Configuração Fiscal muda o cadastro no serviço e só é gravado se ele aceitar; exige servidor liberado e uma nota de homologação autorizada (cancelada depois também vale, se tem chave de acesso); o ambiente de cada nota vem do serviço | ✅ |
| Webhook cadastrado pelo próprio ERP | Ao enviar o certificado e ao salvar a Configuração Fiscal, o ERP cadastra no serviço fiscal o endereço público (de configuração) e o segredo; falha aparece na tela e o cartão mostra se está ativo | ✅ |
| Acréscimo da maquininha fecha a conta | O acréscimo repassado é cobrado na conta do cliente (saldo fecha em zero) e estornado no cancelamento; o total do pedido, a comissão e a NF-e continuam pelo valor dos produtos (taxa de cartão não vai para a nota); só configurações da loja altera as taxas | 🟡 |
| PIS/COFINS só com CST aceito | Regra de PIS/COFINS só com CST que o serviço fiscal emite e alíquota de 0 a 100; duas regras vigentes no mesmo regime são recusadas; só quem tem configuração fiscal altera | 🟡 |
| Parcelas e entrega conferidas antes de emitir | Boleto com soma diferente do total, vencimento no passado ou fora de ordem é recusado; parcela vencida e endereço de entrega incompleto barram a emissão (a SEFAZ recusaria) | 🟡 |
| Série do serviço não é sobrescrita | A série do Perfil do Emitente só vai ao serviço quando alguém a define; vazio vale a que está lá | 🟡 |
| GTIN inválido não vai para a nota | Só GTIN com dígito verificador certo é enviado; código de barras inválido vira “SEM GTIN” em vez de a SEFAZ recusar a nota | 🟡 |
| Numeração não volta para trás | “Definir próximo número” exige `fiscal.config`, pede confirmação e o serviço recusa número já usado (409), com o motivo na tela | 🟡 |
| CNPJ repetido não vira outra empresa | Se o serviço fiscal já tem o CNPJ, o setup para com erro claro; o sistema não liga a loja a um cadastro existente sozinho | 🟡 |
| Webhook fiscal sem segredo fixo | Em produção o webhook exige segredo próprio (sem ele, recusa); assinatura comparada em tempo constante | ✅ |
| Tributo que o serviço não emite bloqueia | CST/CSOSN fora da lista aceita pelo regime não é enviado: o operador vê a causa em vez de uma nota errada | ✅ |
| Atualização atrasada não desfaz nada | Webhook ou consulta atrasada não reabre nota cancelada nem rebaixa nota autorizada | ✅ |
| Cancelamento só com permissão | `fiscal.cancel` e escopo por loja; nada de cancelar nota de outra loja | ✅ |
| Pagamento e total conferem | O total pago enviado é o do pedido (frete não é somado duas vezes); pagamento menor que o total avisa, **maior bloqueia** a emissão | ✅ |

### 3.5 Pontos de atenção de segurança (a resolver antes de produção)
- **Segredo do webhook:** corrigido (em produção exige `FISCAL_WEBHOOK_SECRET` próprio e recusa o valor de exemplo). ✅
  Antes de produção, **definir `FISCAL_WEBHOOK_SECRET` e `FISCAL_WEBHOOK_URL` no servidor**; o ERP cadastra o webhook no
  NexosFiscal sozinho (confira o cartão do webhook na Configuração Fiscal).
- **Segredo do login (`JWT_SECRET`):** corrigido na 1.22.0. O contêiner de produção não recebia a variável e usava
  `changeme`; agora o compose de produção exige a variável e o backend não sobe sem ela. **Definir `JWT_SECRET` no Coolify
  antes do deploy da 1.22.0** (todos entram de novo depois da troca). ✅
- **Permissões que só valem na tela:** pedidos, compras, fornecedores, despesas, catálogo e auditoria não conferem permissão
  no servidor (só o módulo da loja); 27 permissões não controlam nada hoje e 4 só escondem o menu. Levantamento e proposta em
  `docs/PERMISSOES.md`. Depende de decidir quem faz o quê por papel antes de ligar no servidor. 🔜
- **Alterar as configurações da loja** (`PATCH /settings`, ex.: taxa de entrega) hoje só exige o módulo
  Administração, sem permissão específica de papel. Correção pronta no stash `wip usuarios-desativar backend`
  (`clinic.settings.manage`); falta testar e mergear. 🔜
- Alíquotas fiscais do seed são genéricas e precisam de revisão do contador antes de nota real. 🔜
- Confirmação explícita ao ligar produção e registro de quem liberou. 🔜

---

## 4. Como manter este documento

1. Terminou uma feature ou proteção? Acrescente a linha na tabela certa, com o status.
2. Mergeou na `main`? Troque 🟡 por ✅.
3. Registre também no Manual do Operador (`clinicos-web/src/app/dashboard/ajuda/page.tsx`) e, se for grande, em
   um doc próprio em `docs/`.
4. Na hora de montar o PowerPoint (skill `apresentacao-pptx`), use as seções 2 e 3 como roteiro: cada área vira
   um bloco e a seção 3 vira o bloco “Segurança e confiabilidade”.
