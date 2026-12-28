# Changelog

All notable changes to this project will be documented in this file. See [standard-version](https://github.com/conventional-changelog/standard-version) for commit guidelines.

### [1.27.1](https://github.com/MatheusRapax/RevestimentosOS/compare/v1.27.0...v1.27.1) (2026-12-28)


### Bug Fixes

* **fiscal:** nota de homologação cancelada que foi autorizada libera a troca para produção ([1c857bb](https://github.com/MatheusRapax/RevestimentosOS/commit/1c857bbf07bec67f8e2ac16cc8493ec6767bdc51))

## [1.27.0](https://github.com/MatheusRapax/RevestimentosOS/compare/v1.26.0...v1.27.0) (2026-12-28)


### Features

* **fiscal:** regras de uma nota viva por pedido em cada ambiente ([4a4ade8](https://github.com/MatheusRapax/RevestimentosOS/commit/4a4ade878174453f31ac9a3eca69c116eaa59525))
* **pedidos:** detalhe do pedido informa a situação fiscal no ambiente da loja ([046f8e3](https://github.com/MatheusRapax/RevestimentosOS/commit/046f8e360f43407080b7c0bbc443b77ecbc030fd))
* **pedidos:** Emitir NF-e oficial quando o pedido só tem nota de homologação ([0652de1](https://github.com/MatheusRapax/RevestimentosOS/commit/0652de1f353545ea62a54c5a717acd1b0c1f79a7))


### Bug Fixes

* **fiscal:** NF-e oficial não sobrescreve a de homologação ([8099d94](https://github.com/MatheusRapax/RevestimentosOS/commit/8099d94f8a5d5e8a9cc010c13d99dcc1ddafffed))
* **pedidos:** nota cancelada também libera emitir NF-e de novo ([ad64c38](https://github.com/MatheusRapax/RevestimentosOS/commit/ad64c380da6cc4970fea1f9f85e37f956a6c67bb))

## [1.26.0](https://github.com/MatheusRapax/RevestimentosOS/compare/v1.25.0...v1.26.0) (2026-12-24)


### Features

* **arquitetos:** campo Conta / PIX no cadastro do arquiteto ([8b26f74](https://github.com/MatheusRapax/RevestimentosOS/commit/8b26f74331b9c621e44a7d82377a496b54ac727f))
* **estoque:** gestor escolhe o custo quando a nota diverge do cadastro ([e2e91e6](https://github.com/MatheusRapax/RevestimentosOS/commit/e2e91e6a55a5d6a734509f8c46d0b78f6c83974a))
* **web:** Conta / PIX e tela Ver dados do arquiteto ([a3b7191](https://github.com/MatheusRapax/RevestimentosOS/commit/a3b71913801d5ca18455560ba2a904ea7e39d098))
* **web:** janela de aprovação da entrada com a escolha do custo ([52ec405](https://github.com/MatheusRapax/RevestimentosOS/commit/52ec405362b46d99774013eefd04de2efa8e720e))


### Bug Fixes

* **estoque:** custo do m² na entrada e dados fiscais da nota no produto ([ea45ef4](https://github.com/MatheusRapax/RevestimentosOS/commit/ea45ef4fa08e185c51f231767ee5efb0ff8f854b))
* **produtos:** prévia do preço usa o markup global da loja, igual ao catálogo ([e7e5eb5](https://github.com/MatheusRapax/RevestimentosOS/commit/e7e5eb5a4da2b7140298c70c5b79b32af124c934))
* **web:** nota em M² não multiplica mais o custo da caixa duas vezes ([c09f575](https://github.com/MatheusRapax/RevestimentosOS/commit/c09f5758e482ca18c59bf9e4fce4449deab66061))

## [1.25.0](https://github.com/MatheusRapax/RevestimentosOS/compare/v1.24.0...v1.25.0) (2026-12-21)


### Features

* **fiscal:** Editar Cliente abre o cadastro na própria revisão da nota ([9508b82](https://github.com/MatheusRapax/RevestimentosOS/commit/9508b8295c1805a756237027025f3b102da5989f))
* **orcamentos:** aprovar e converter exigem cliente completo; trocar o cliente do orçamento ([387660c](https://github.com/MatheusRapax/RevestimentosOS/commit/387660cd8e0c7ee9a0acbe87ae6c6389ccd587f8))
* **web:** atalho Financeiro > Taxas da Maquininha no menu ([17ba8aa](https://github.com/MatheusRapax/RevestimentosOS/commit/17ba8aa195aa5cf2c863c8d05507b637ace8ae30))
* **web:** orçamento pede para completar ou associar o cliente antes de aprovar/converter ([69d665f](https://github.com/MatheusRapax/RevestimentosOS/commit/69d665f7562c16c61f993bb508c86c1bcc26a0ef))

## [1.24.0](https://github.com/MatheusRapax/RevestimentosOS/compare/v1.23.0...v1.24.0) (2026-12-18)


### Features

* **pagamentos:** taxas da maquininha por forma e parcelas, repassadas ou absorvidas ([76b93e4](https://github.com/MatheusRapax/RevestimentosOS/commit/76b93e4da31f01fe9538cd2fd02669c449b64dc3))
* **web:** taxas da maquininha nas configurações, no pagamento do pedido e no financeiro ([c5cad1e](https://github.com/MatheusRapax/RevestimentosOS/commit/c5cad1e5dabcb8898a5828c35cfff443d62c7c09))


### Bug Fixes

* **orcamentos:** Baixar PDF baixa de verdade, com nome editável "Orçamento Nº - Cliente" ([862bd85](https://github.com/MatheusRapax/RevestimentosOS/commit/862bd85acbde69a3871557f508f2f9e325e3acc8))

## [1.23.0](https://github.com/MatheusRapax/RevestimentosOS/compare/v1.22.0...v1.23.0) (2026-12-03)


### Features

* **financeiro:** boletos em parcelas na venda a prazo ([dd12bfc](https://github.com/MatheusRapax/RevestimentosOS/commit/dd12bfcb89562de98d9254c6b175752510c07a2d))
* **fiscal:** contatos e logo da loja; contatos do cliente, entrega, parcelas e volumes na nota (A23) ([f2c0ec9](https://github.com/MatheusRapax/RevestimentosOS/commit/f2c0ec95767b52e938b0be1c440042d0dc88b52e))
* **fiscal:** logo da loja e do modelo de orçamento vão sozinhos ao serviço fiscal (A23) ([9564cb7](https://github.com/MatheusRapax/RevestimentosOS/commit/9564cb7e27aae48e7e395ec8c052e1664cacb861))
* **fiscal:** pedido, vendedor e usuário nas informações complementares; descrição, GTIN e código do item ([54ad1d0](https://github.com/MatheusRapax/RevestimentosOS/commit/54ad1d0a0af038894be848bf5fcf55821a141a59))
* **fiscal:** regras de PIS/COFINS da loja (listar, criar, editar, encerrar vigência) ([673bd2a](https://github.com/MatheusRapax/RevestimentosOS/commit/673bd2aa1d3b333b11abc6d77a1f41a32f2bbd5c))
* **fiscal:** série da NF-e e texto padrão das informações complementares no Perfil do Emitente (A22) ([a2ff241](https://github.com/MatheusRapax/RevestimentosOS/commit/a2ff241a72ca3e493baafbb7fc53e6063f099111))
* **fiscal:** série, texto padrão e próximo número da NF-e no serviço fiscal (A22) ([d287cd6](https://github.com/MatheusRapax/RevestimentosOS/commit/d287cd6dae724bcf13f79bdd578d422f68f23fb8))
* **pedidos:** endereço de entrega e volumes do pedido para a NF-e (A23) ([182dad5](https://github.com/MatheusRapax/RevestimentosOS/commit/182dad5218ae27a6ebbfeb0f617257cc64158dec))
* **usuarios:** código do usuário na loja (código do vendedor) ([fde1c4c](https://github.com/MatheusRapax/RevestimentosOS/commit/fde1c4c318088d7c420db69b3b0d2f8a28e98d1e))
* **web:** boletos em parcelas e dados da nota (entrega e volumes) no pedido (A23) ([5381d1c](https://github.com/MatheusRapax/RevestimentosOS/commit/5381d1c28dd9f5dc2c98839f91d3eee5cff94fd3))
* **web:** cartão do logo mostra origem e recusa; aviso ao salvar o modelo de orçamento e a loja (A23) ([a54884a](https://github.com/MatheusRapax/RevestimentosOS/commit/a54884a709860f5a5cc58785c3cf3c92bb7446ba))
* **web:** regras de PIS/COFINS na Configuração Fiscal e na revisão da nota ([276fa3a](https://github.com/MatheusRapax/RevestimentosOS/commit/276fa3a2835412c949fa23a327e68d81108e318a))
* **web:** série, texto padrão e próximo número da NF-e na configuração fiscal (A22) ([6d7d83c](https://github.com/MatheusRapax/RevestimentosOS/commit/6d7d83c06fbbd1a9077782ad4bc6edf788be01da))
* **web:** telefone, e-mail e logo da loja no Perfil do Emitente (A23) ([d34675e](https://github.com/MatheusRapax/RevestimentosOS/commit/d34675ed963ab3b1056f344c8b7322a69f28fa36))


### Bug Fixes

* **fiscal:** alíquotas no padrão brasileiro na mensagem de regra repetida ([434c0b6](https://github.com/MatheusRapax/RevestimentosOS/commit/434c0b6635487a9becdbd8a49e062e7d0d028ad7))
* **fiscal:** migration do A23 só aditiva (série escolhida vira coluna nova) ([6cc7c64](https://github.com/MatheusRapax/RevestimentosOS/commit/6cc7c64a75c13acec58149407e6e53c421b6b810))

## [1.22.0](https://github.com/MatheusRapax/RevestimentosOS/compare/v1.21.0...v1.22.0) (2026-11-10)


### Features

* **estoque:** filtro de produtos com estoque disponível ([6172361](https://github.com/MatheusRapax/RevestimentosOS/commit/61723617fb319c6d3136d7f81681dd4330e8d6f3))
* **fiscal:** dias restantes e nível do certificado no status fiscal ([c381267](https://github.com/MatheusRapax/RevestimentosOS/commit/c3812674b40319487dd57b1892d0c0029f9d3ab9))
* **fiscal:** o ERP cadastra o próprio webhook no serviço fiscal ([f890d20](https://github.com/MatheusRapax/RevestimentosOS/commit/f890d206e49c21eaca038743a836aac43c330ae3))
* **fiscal:** tratar o webhook CertificateExpiring e expor o aviso de vencimento do certificado ([07df405](https://github.com/MatheusRapax/RevestimentosOS/commit/07df4051196daf268600168c76dd4d9d2dba26d1))
* **fiscal:** trocar o ambiente muda o tenant no serviço fiscal (A20) ([09e0b68](https://github.com/MatheusRapax/RevestimentosOS/commit/09e0b68e7b6a00764134f9384b62e0df2540ec94))
* **web:** aviso de vencimento do certificado para quem cuida da configuração fiscal ([f28980b](https://github.com/MatheusRapax/RevestimentosOS/commit/f28980b405dae955fb47202d01d3e2b98a7bfa2b))
* **web:** cartão do webhook na configuração fiscal e aviso quando o cadastro falha ([6cb9a45](https://github.com/MatheusRapax/RevestimentosOS/commit/6cb9a45bfec32aa0258781a348d52e66062db996))
* **web:** confirmação e motivo da recusa ao trocar o ambiente fiscal ([943dc4d](https://github.com/MatheusRapax/RevestimentosOS/commit/943dc4d8b1397bfc80e87dc38006345e801185b7))
* **web:** filtro "com estoque" na tela de Estoque e no Catálogo de Vendas ([b1c9b0f](https://github.com/MatheusRapax/RevestimentosOS/commit/b1c9b0f254403e11bbb5aa17e3bb88436190fc15))


### Bug Fixes

* **fiscal:** mantém a regra de certificado presente na configuração fiscal ([77ad92e](https://github.com/MatheusRapax/RevestimentosOS/commit/77ad92e4d945a88a71bded1a0d6a7ab95e7873ef))
* **fiscal:** reenviar o certificado não cria outra empresa no serviço (A19) ([621c06d](https://github.com/MatheusRapax/RevestimentosOS/commit/621c06d83bf65cdc605989b436347af03de729c5))
* **seguranca:** backend recusa subir em produção sem JWT_SECRET própria (A21) ([5e66c9a](https://github.com/MatheusRapax/RevestimentosOS/commit/5e66c9a4d0cdbe2da499ee9287d29edd630f0449))
* **web:** certificado inválido na revisão fiscal ([eae1608](https://github.com/MatheusRapax/RevestimentosOS/commit/eae16080b929c2c3caf56dc4c4cba65863f1c244))

## [1.21.0](https://github.com/MatheusRapax/RevestimentosOS/compare/v1.20.0...v1.21.0) (2026-11-07)


### Features

* **vendas:** aviso na tela para quem vê só as suas vendas, manual e documentação da visibilidade por vendedor ([bbc59b6](https://github.com/MatheusRapax/RevestimentosOS/commit/bbc59b61d482b33207d581905945beddbb63ba10))
* **vendas:** cada vendedor vê só as suas vendas; a permissão 'Ver as vendas de todos os vendedores' libera tudo ([62f2ef4](https://github.com/MatheusRapax/RevestimentosOS/commit/62f2ef4cfaaf54ae085c1682c3d75a1a4a37e245))
* **vendas:** tela e botões para transferir vendas entre vendedores ([dafa6cc](https://github.com/MatheusRapax/RevestimentosOS/commit/dafa6cc76eea24959058851644496c7f03facffd))
* **vendas:** transferir orçamentos e pedidos entre vendedores, com histórico e aviso de comissão ([f724127](https://github.com/MatheusRapax/RevestimentosOS/commit/f7241275962b0dc5cf4cfcfe213a2b8a5afea45e))

## [1.20.0](https://github.com/MatheusRapax/RevestimentosOS/compare/v1.19.1...v1.20.0) (2026-11-07)


### Features

* **fiscal:** aviso 'Aguardando a SEFAZ' e botão Tentar novamente no card da nota (A11) ([8686af8](https://github.com/MatheusRapax/RevestimentosOS/commit/8686af85491caca3fee24d6dcedf3d232d5cb883))
* **fiscal:** AWAITING_SEFAZ como em andamento, NFeDelayed como aviso e tentar novamente (A11, A12) ([4d7ebef](https://github.com/MatheusRapax/RevestimentosOS/commit/4d7ebef43aea9e6823b437607a27d65133a6351a))
* **fiscal:** bloquear CST que o serviço ainda não emite e mostrar os erros do 400 na revisão (A2) ([afc8f9d](https://github.com/MatheusRapax/RevestimentosOS/commit/afc8f9d84b74aa553df48f5d42634024b95eece2))
* **fiscal:** cancelamento de NF-e em andamento até a SEFAZ confirmar (A3) ([7423974](https://github.com/MatheusRapax/RevestimentosOS/commit/74239743362d40a5b6e755187026f3e318bcb310))
* **fiscal:** colunas para ambiente, cancelamento em andamento, evento recusado e reconciliação ([7364d0f](https://github.com/MatheusRapax/RevestimentosOS/commit/7364d0fa7c909335094edb1d439564cf27e4d499))
* **fiscal:** enviar ao serviço os campos fiscais que faltavam no payload (A1) ([1a3274d](https://github.com/MatheusRapax/RevestimentosOS/commit/1a3274d00b8dd6fbdc0c3beaca903b416be0860a))
* **fiscal:** erro do serviço em item diz o nome do produto na revisão ([5c3b709](https://github.com/MatheusRapax/RevestimentosOS/commit/5c3b7097c30c39e47d705501e69763c3abb81550))
* **fiscal:** montar a identidade do emitente a partir do Perfil Fiscal ([f143df5](https://github.com/MatheusRapax/RevestimentosOS/commit/f143df5b31647480affbb9bf4e645e09ed57df1c))
* **fiscal:** reconciliação periódica por GET /nfe?updatedSince= e registro de série, número e ambiente (A7) ([bd1b1d3](https://github.com/MatheusRapax/RevestimentosOS/commit/bd1b1d33cb6a687cdde1fea6e389a383e5df540f))
* **fiscal:** revisão da NF-e em linguagem simples e seletor de NCM ([9fdf58e](https://github.com/MatheusRapax/RevestimentosOS/commit/9fdf58eb10bda38eac6880c4c66db525ef2b860d))
* **fiscal:** tela com sincronização do emitente, conferência do certificado e alertas de IE/logradouro ([169908d](https://github.com/MatheusRapax/RevestimentosOS/commit/169908d1495eb839ac6bd6f0acba0e496e0386ad))
* **fiscal:** tela de cancelamento, aviso de homologação e motivo de evento recusado no card da nota (A3, A7) ([1858e20](https://github.com/MatheusRapax/RevestimentosOS/commit/1858e200ce87df4f9bbe6d7755e7db7a1dacfa29))
* **permissoes:** catálogo com texto claro, categoria, tela e situação de cada permissão ([79ed5df](https://github.com/MatheusRapax/RevestimentosOS/commit/79ed5df331994844747b04d7036ef489d62de9e2))
* **permissoes:** editor de permissões por área, em linguagem de loja, nas duas telas de papéis ([d1084f1](https://github.com/MatheusRapax/RevestimentosOS/commit/d1084f15cae2b310940036c1bb91bf034ae79b28))


### Bug Fixes

* **fiscal:** entender o 400 do serviço em formato ProblemDetails e mostrar cada campo ao operador ([be84a57](https://github.com/MatheusRapax/RevestimentosOS/commit/be84a5769debe0c376ba4b1c51047ac276e607a5))
* **fiscal:** operação calculada do cadastro, sem UF padrão SP e produto só precisa de NCM e origem ([5f01a72](https://github.com/MatheusRapax/RevestimentosOS/commit/5f01a72efe4534d33231d32f873c31678e2c18a8))
* **fiscal:** pagamento maior que o total bloqueia a emissão; documenta o que o NexosFiscal confirmou ([dfb1fcb](https://github.com/MatheusRapax/RevestimentosOS/commit/dfb1fcb8946b8b3c875a9514997cc6181a80f9cc))
* **fiscal:** repassar a mensagem do serviço quando ela vem como texto puro; série no card e aviso de espera sem repetição ([67270bf](https://github.com/MatheusRapax/RevestimentosOS/commit/67270bf3d93abd218b2e0bc015a996c42f2204cb))
* **fiscal:** setup do tenant usa o perfil como fonte da verdade, envia endereço e sincroniza ([b3f6977](https://github.com/MatheusRapax/RevestimentosOS/commit/b3f6977f35e4d182686fe93f93fb72bc685335af))
* **fiscal:** webhook não apaga mais o erro da nota e FAILED deixa de ficar em processamento ([f9ae766](https://github.com/MatheusRapax/RevestimentosOS/commit/f9ae766acb28f96a0e31f7195b2a3890d22a9ca1))
* **permissoes:** bloquear as telas de Configuração Fiscal, Regras de Comissão e Ambientes para quem não tem a permissão ([b1fc09d](https://github.com/MatheusRapax/RevestimentosOS/commit/b1fc09d1c1a8dc312c3aa0cde9797c48d8d2ae38))
* **seguranca:** webhook fiscal recusa produção sem segredo próprio e compara a assinatura em tempo constante ([fe731ca](https://github.com/MatheusRapax/RevestimentosOS/commit/fe731caae446230949c76c55caa674d84ee085c4))

### [1.19.1](https://github.com/MatheusRapax/RevestimentosOS/compare/v1.19.0...v1.19.1) (2026-11-05)


### Bug Fixes

* **fiscal:** trava de segurança — nenhuma emissão em produção sem liberação no servidor ([d780056](https://github.com/MatheusRapax/RevestimentosOS/commit/d780056b3dd388d7dcfa3bc7bb787f9e8cf0a6e4))

## [1.19.0](https://github.com/MatheusRapax/RevestimentosOS/compare/v1.18.2...v1.19.0) (2026-11-05)


### Features

* **fiscal:** buscar Perfil do Emitente pelo CNPJ e enviar o perfil no setup ([37ee28c](https://github.com/MatheusRapax/RevestimentosOS/commit/37ee28c53f0dd15bd6efc2d64c96e3e3adaa81be))
* **fiscal:** status real do certificado digital na tela fiscal ([ed1c269](https://github.com/MatheusRapax/RevestimentosOS/commit/ed1c269a77c6319d9eb6c479ae45bb334ea6f237))

### [1.18.2](https://github.com/MatheusRapax/RevestimentosOS/compare/v1.18.1...v1.18.2) (2026-11-05)


### Bug Fixes

* **promocoes:** telas Nova e Editar Campanha quebravam ([2d7312f](https://github.com/MatheusRapax/RevestimentosOS/commit/2d7312f3921e41ab1e1bb87b9444400a108c8184))

### [1.18.1](https://github.com/MatheusRapax/RevestimentosOS/compare/v1.18.0...v1.18.1) (2026-11-04)


### Bug Fixes

* **estoque:** nova entrada manual sem chave de acesso dava 500 na segunda tentativa ([f94d6fd](https://github.com/MatheusRapax/RevestimentosOS/commit/f94d6fdfb8d83c23cfcc7a9a732510d0ffb5c29f))

## [1.18.0](https://github.com/MatheusRapax/RevestimentosOS/compare/v1.17.0...v1.18.0) (2026-10-30)


### Features

* **estoque:** entrada com busca por SKU, cadastro de produto na nota e lote obrigatório ([a801a2f](https://github.com/MatheusRapax/RevestimentosOS/commit/a801a2fa06db9debd6642ba7cf6eae92dff29285))


### Bug Fixes

* **estoque:** mensagem de busca sem resultado dizia "certificado" em vez de "produto" ([7514867](https://github.com/MatheusRapax/RevestimentosOS/commit/7514867609ed6dc96f609e1ce3099af6877b9b5f))

## [1.17.0](https://github.com/MatheusRapax/RevestimentosOS/compare/v1.16.0...v1.17.0) (2026-10-02)


### Features

* **orcamentos:** duplicar item do orçamento + produto avulso direto no catálogo ([db0440e](https://github.com/MatheusRapax/RevestimentosOS/commit/db0440e0c2e1dd17de606840bad0ed7b6df5d5eb))

## [1.16.0](https://github.com/MatheusRapax/RevestimentosOS/compare/v1.15.1...v1.16.0) (2026-09-16)


### Features

* **orcamentos:** ocultar desconto na impressão por item (sem afetar dado financeiro) ([d64e841](https://github.com/MatheusRapax/RevestimentosOS/commit/d64e8414617a1f591e03ee18dee55b5d8e82323e))

### [1.15.1](https://github.com/MatheusRapax/RevestimentosOS/compare/v1.15.0...v1.15.1) (2026-09-16)


### Bug Fixes

* **auth:** reautenticação sem perda de dados quando a sessão expira de vez ([8574c59](https://github.com/MatheusRapax/RevestimentosOS/commit/8574c5910578306905a016206d2f3999296f2bc6))
* **auth:** renovação de sessão deslizante — token não expira mais durante uso ativo ([8a38e01](https://github.com/MatheusRapax/RevestimentosOS/commit/8a38e017dafa977cd9c08eae49340c2d835def7a))

## [1.15.0](https://github.com/MatheusRapax/RevestimentosOS/compare/v1.14.0...v1.15.0) (2026-09-16)


### Features

* **fiscal:** Fase 0.1 + 0.3 — perfil do emitente + campos fiscais do cliente ([8ac6124](https://github.com/MatheusRapax/RevestimentosOS/commit/8ac61240d28c87439be414226e77849a301b1760))
* **fiscal:** Fase 0.2 — campos fiscais de unidade do produto + origem ([fc07950](https://github.com/MatheusRapax/RevestimentosOS/commit/fc07950815fc3ca70076a91270d5502f36602d09))
* **fiscal:** Fase 1 + 0.4 — motor de CFOP e cálculo de tributos ([29cfc32](https://github.com/MatheusRapax/RevestimentosOS/commit/29cfc32ec79cd97b2cc20585c476325f56207189))
* **fiscal:** Fase 2.1 + 2.2 — pré-flight forte + POST /fiscal/validate/:orderId ([6ad85aa](https://github.com/MatheusRapax/RevestimentosOS/commit/6ad85aab453c33ec38f4631a11d0b087166711d6))
* **fiscal:** Fase 2.3 — tela de revisão fiscal antes de emitir ([7201391](https://github.com/MatheusRapax/RevestimentosOS/commit/7201391b72fdc6a11d12bb241f46fd8c3e20362a))


### Bug Fixes

* **fiscal:** 3 bugs achados no QA completo do módulo fiscal ([8b54dc0](https://github.com/MatheusRapax/RevestimentosOS/commit/8b54dc0520d52b206f314c972592f4f39cd90c89))
* **fiscal:** download autenticado de XML/DANFE + status reativo + setup alinhado ([af3c841](https://github.com/MatheusRapax/RevestimentosOS/commit/af3c841781799d74b7cf80ae7f61934ccae46154))
* **fiscal:** normalizar documento e CEP antes de enviar ao NexosFiscal ([08fb0dc](https://github.com/MatheusRapax/RevestimentosOS/commit/08fb0dc2129f496d0cbfc1a1433ecde3b75a37c5))
* **fiscal:** pré-preencher NCM/CFOP/CST/Origem já cadastrados no FastInputModal ([1ed0956](https://github.com/MatheusRapax/RevestimentosOS/commit/1ed095686ad5c2afae4a7e5c3ca0996fbea75b7f))
* **fiscal:** sincronizar status ao reemitir pedido já processado ([95db115](https://github.com/MatheusRapax/RevestimentosOS/commit/95db115471b8020677f94b773b935faaa5a243fe))
* **precos:** recálculo automático de markup + atualização de preço em orçamento ([6b896a5](https://github.com/MatheusRapax/RevestimentosOS/commit/6b896a5895c28a9db2dffebfeadb7e9fdec35239))
* **tenant:** req.user.clinicId sempre undefined em brands/categories/import + falha de isolamento entre clínicas ([aed99f1](https://github.com/MatheusRapax/RevestimentosOS/commit/aed99f1d3c56bc90fc69ba60b46ee6d91bc43c17))

## [1.14.0](https://github.com/MatheusRapax/RevestimentosOS/compare/v1.13.1...v1.14.0) (2026-09-05)


### Features

* Manual do Operador dentro do sistema ([ce6957b](https://github.com/MatheusRapax/RevestimentosOS/commit/ce6957bf7419fe16a2221949d765403996c82090))

### [1.13.1](https://github.com/MatheusRapax/RevestimentosOS/compare/v1.13.0...v1.13.1) (2026-09-05)


### Bug Fixes

* **qa:** afrouxa CreateServiceInvoiceDto p/ não regredir produção ([8160818](https://github.com/MatheusRapax/RevestimentosOS/commit/8160818be384c76fe6b28047a8d4f0c992b1c0af))
* **qa:** correções da revisão de risco p/ produção ([3836df5](https://github.com/MatheusRapax/RevestimentosOS/commit/3836df5c41208487b48e0cf1d58108a3e7f0ddf4))
* **qa:** F-FIN-7 — custo médio ponderado móvel na entrada de estoque ([05726cd](https://github.com/MatheusRapax/RevestimentosOS/commit/05726cde6d8267fe8a8de0b7de51e319156aec16))

## [1.13.0](https://github.com/MatheusRapax/RevestimentosOS/compare/v1.12.0...v1.13.0) (2026-09-05)


### Bug Fixes

* **qa:** ajustes visuais das telas dos fluxos (V1,V2) ([1cd4668](https://github.com/MatheusRapax/RevestimentosOS/commit/1cd46680c783f6a4b3657a477b60af5a6c1a9503))
* **qa:** boleto bloqueado p/ qualquer pedido já pago (F-FIN-4) ([7d1c758](https://github.com/MatheusRapax/RevestimentosOS/commit/7d1c758d201dec5af2472366626211fa4e3a4e39))
* **qa:** comissões e financeiro (F-COMM-1/2/3/4, F-FIN-1/6) ([5c37281](https://github.com/MatheusRapax/RevestimentosOS/commit/5c372816f30e81a6b0ff5a87224dad65229358e0))
* **qa:** F1 — atomicidade completa do pagamento do pedido ([37d4440](https://github.com/MatheusRapax/RevestimentosOS/commit/37d444037a15701c4954ba749c6740ca0518e687))
* **qa:** máquinas de estado e integridade (F1-parcial,F2,F3,F8,F-RMA-1/2/3) ([f12866f](https://github.com/MatheusRapax/RevestimentosOS/commit/f12866fe021717c6e14cc7e9452870cc45f8c835))
* **qa:** validação de entrada (F2,F4,F5,F6,F7,F-RMA-4,F-COMM-5,F-FIN-2/3/4/5) ([6892390](https://github.com/MatheusRapax/RevestimentosOS/commit/6892390fc203ef3526ae9d511d5454f0e299ced2))

## [1.12.0](https://github.com/MatheusRapax/RevestimentosOS/compare/v1.11.1...v1.12.0) (2026-09-05)


### Features

* **ui:** menu lateral com versão mobile em gaveta (U3) ([727b67e](https://github.com/MatheusRapax/RevestimentosOS/commit/727b67e18c9e360b1854449862eb46dc5d30c8f6))


### Bug Fixes

* **ui:** header não sobrepõe mais título/botão em telas de celular (U1, U2, U4) ([b1bfe1b](https://github.com/MatheusRapax/RevestimentosOS/commit/b1bfe1b195cadbc6d32fe5249f94eb9a754ce409))

### [1.11.1](https://github.com/MatheusRapax/RevestimentosOS/compare/v1.11.0...v1.11.1) (2026-09-04)


### Bug Fixes

* **cadastros:** corrigir tipo do helper keep/keepField que quebrava o build de produção ([7344710](https://github.com/MatheusRapax/RevestimentosOS/commit/7344710392ba6214b3b18a8af2e1aee984805221))
* **orcamentos:** busca da lista de orçamentos não filtrava nada ([ee53684](https://github.com/MatheusRapax/RevestimentosOS/commit/ee536844728cc04c1c7802eded21955089ffe2bf))

## [1.11.0](https://github.com/MatheusRapax/RevestimentosOS/compare/v1.10.0...v1.11.0) (2026-09-04)


### Features

* **stock:** modal de divergência na tela "Continuar Entrada" (A9) ([c8874be](https://github.com/MatheusRapax/RevestimentosOS/commit/c8874be563f551d3904c8022dd9b759796a37e59))
* **stock:** padronizar forms de produto e custo caixa <-> m² (Fase 2) ([44e2030](https://github.com/MatheusRapax/RevestimentosOS/commit/44e203034c67af3d9f16bb6fd740bba365d618dd))


### Bug Fixes

* **cadastros:** lookups preenchem só campos vazios + formatação de doc/telefone na exibição (Fase 6) ([97f02b2](https://github.com/MatheusRapax/RevestimentosOS/commit/97f02b273316e600c230b19dfd5f6874e370e657))
* **dev:** corrigir build e seed do docker-compose local (Fase 1) ([7085eb0](https://github.com/MatheusRapax/RevestimentosOS/commit/7085eb087c46e6614b59d8823a7ed90eb2047f23))
* **finance:** lançar cobrança da venda na conta-corrente do cliente (A7) ([261edcd](https://github.com/MatheusRapax/RevestimentosOS/commit/261edcdcf799aa8bb3c542526d73f8b0843d3c97))
* lote de cosméticos, datas e validação (Fase 7 — L2..L14) ([2866061](https://github.com/MatheusRapax/RevestimentosOS/commit/28660614190041a3f3ae9ab836426984255a2e8d))
* **orders:** gate quote actions by status and retire AGUARDANDO_MATERIAL (Fase 5) ([7a72b48](https://github.com/MatheusRapax/RevestimentosOS/commit/7a72b4826e7db6c56a52f9fc6a74d9500800b010))
* **pedidos:** quebra de desconto/frete no drawer + investigação O1/O2 (Fase 8) ([c6ce787](https://github.com/MatheusRapax/RevestimentosOS/commit/c6ce7877b1e465af0cb9c4988a4f5f1aee85aedf))
* **stock:** normalizar unit e derivar saleType no cadastro de produto (A3, A4) ([2ab2ef0](https://github.com/MatheusRapax/RevestimentosOS/commit/2ab2ef0848c8cc4d76fdcf2ccd550e1e93468b80))
* **stock:** recebimento de PC, custo e baixa de reservas (B3, A5, A6, A8) ([6b561c0](https://github.com/MatheusRapax/RevestimentosOS/commit/6b561c0c87ee9d6de09a4dba551dd31ff244c62c))

## [1.10.0](///compare/v1.9.0...v1.10.0) (2026-08-20)


### Features

* **quotes:** melhorar UI do combobox de produto e robustez; ampliar espaço do popover de produtos para evitar cortes f3b47ee

## [1.9.0](///compare/v1.8.0...v1.9.0) (2026-08-19)


### Features

* **quotes:** adicionar reordenação de itens e correção de ambientes b192130

## [1.8.0](///compare/v1.7.4...v1.8.0) (2026-08-09)


### Features

* **admin:** add mapping cache management panel for super admin 5943a0c


### Bug Fixes

* add traefik.enable=true and relax frontend depends_on to fix no available server error f920ef5
* change localhost to 127.0.0.1 in docker healthchecks to fix IPv6 resolution issues causing unhealthy containers b955ab7
* **quotes:** display price per m2 instead of box price for ad-hoc products f017c59
* remove env_file references in docker-compose.prod.yml that cause instant failure 42c83c9
* remove tsconfig.tsbuildinfo from git to prevent empty build artifacts in docker d206eca
* replace wget --spider with wget -qO /dev/null in frontend healthcheck (BusyBox/Alpine does not support --spider) c4186ec
* resolve TypeScript errors in ai-import.service.ts causing build failure 8caad81

### [1.7.4](///compare/v1.7.3...v1.7.4) (2026-08-02)

### [1.7.3](///compare/v1.7.2...v1.7.3) (2026-07-27)


### Bug Fixes

* **config:** move serverActions config to experimental block in nextjs config 6e3308b
* **ui:** correct math for m2 pricing based on box price from database 5b42bf9

### [1.7.2](///compare/v1.7.1...v1.7.2) (2026-07-27)


### Bug Fixes

* **db:** add missing quote history migration and increase nextjs body size limit d8c8a49

### [1.7.1](///compare/v1.7.0...v1.7.1) (2026-07-27)


### Bug Fixes

* **catalog:** resolve typescript build errors on lots interface and fetch params 4fa40d1

## [1.7.0](///compare/v1.6.0...v1.7.0) (2026-07-27)


### Features

* **quotes:** refatoração do ciclo de vida e estabilização de regras de negócio 7b575c7
* **vendas:** modernização do catálogo de produtos e sistema de filtros avançados 88b7967

## [1.6.0](///compare/v1.5.0...v1.6.0) (2026-07-25)


### Features

* **quotes:** implementar funcionalidade de duplicação de orçamentos c3014bd

## [1.5.0](///compare/v1.4.2...v1.5.0) (2026-07-21)


### Features

* **quotes:** show original and discounted unit price in quote UI and PDF 7342e22


### Bug Fixes

* **products:** fix manual price override for M2 products 397c096

### [1.4.2](///compare/v1.4.1...v1.4.2) (2026-07-20)


### Bug Fixes

* **prisma:** add quote payment methods migration 332b3a9
* **quotes:** correções na edição de frete e remoção de desconto global 7a0c1f2

### [1.4.1](///compare/v1.4.0...v1.4.1) (2026-07-20)


### Bug Fixes

* **quotes:** sincroniza layout de impressão web e corrige quebra de página do PDF aeb1ca7

## [1.4.0](///compare/v1.3.0...v1.4.0) (2026-07-20)


### Features

* **quotes:** aprimora transparência de descontos em UI e PDF e estabiliza criação de produtos df5a67b

## [1.3.0](///compare/v1.2.0...v1.3.0) (2026-07-17)


### Features

* **import:** suporte a planilhas multi-seção com normalização estrutural universal bcc05cf


### Bug Fixes

* **import-preview:** correção de sintaxe JSX e função de aprovação de anomalias 1808a17

## [1.2.0](///compare/v1.1.1...v1.2.0) (2026-07-10)


### Features

* **stock:** estabilização da importação via IA, paginação e UI de detalhes do produto da46017

### [1.1.1](///compare/v1.1.0...v1.1.1) (2026-07-10)


### Bug Fixes

* estabilização do pipeline de importação IA, orçamentos e cadastro de clientes 42966e1

## [1.1.0](///compare/v1.0.1...v1.1.0) (2026-06-30)


### Features

* **stock:** implementar override de divergências e auditar conciliação dd7d069


### Bug Fixes

* adicionar tipagem de purchaseOrderId no useStockEntries aa06ef1

### [1.0.1](///compare/v1.0.0...v1.0.1) (2026-06-29)

## [1.0.0](///compare/v0.1.20...v1.0.0) (2026-06-29)


### Features

* **fiscal:** parametrização global de CFOP e CST para produtos d970c91

### [0.1.20](///compare/v0.1.19...v0.1.20) (2026-06-29)


### Features

* **fiscal:** implementar pipeline de governanca fiscal e 3-way matching 5db6cda


### Bug Fixes

* **fiscal:** estabilização do fluxo de emissão de NF-e e sincronização de dados 4b5b4fa

### [0.1.19](///compare/v0.1.18...v0.1.19) (2026-06-28)


### Features

* **fiscal:** migração completa da Webmania para NexosFiscal 84b8274


### Bug Fixes

* **stock:** sanitização universal de custos e bloqueio de falsos produtos 0abad5e

### [0.1.18](///compare/v0.1.17...v0.1.18) (2026-06-26)


### Bug Fixes

* resolução de bugs críticos no frontend (orçamentos e importação) e build do backend 23dfb1a

### [0.1.17](///compare/v0.1.16...v0.1.17) (2026-06-24)


### Features

* **stock:** estabiliza pipeline de importação IA com multi-abas e governança de dados 3041d6b

### [0.1.16](///compare/v0.1.15...v0.1.16) (2026-06-24)


### Features

* **stock-import:** implementação completa do pipeline de importação via IA (OpenAI) c6432f2

### [0.1.15](///compare/v0.1.14...v0.1.15) (2026-06-18)


### Features

* **stock:** unified product import pipeline with standard 16-column template cdd258f

### [0.1.14](///compare/v0.1.13...v0.1.14) (2026-06-17)


### Bug Fixes

* padronização financeira do custo de produtos (m² vs Caixa) e correções de UI ec9bd69

### [0.1.13](///compare/v0.1.12...v0.1.13) (2026-06-13)


### Bug Fixes

* estabiliza configuracoes globais, layouts de impressao e widgets 250496f

### [0.1.12](///compare/v0.1.11...v0.1.12) (2026-06-13)


### Bug Fixes

* correções no orçamento, layout de impressão, sessão JWT e arquitetos d40ad26

### [0.1.11](///compare/v0.1.10...v0.1.11) (2026-05-23)


### Features

* Mudança na tabela Lexxa, valor do produto row 18 b2d6d38

### [0.1.10](///compare/v0.1.9...v0.1.10) (2026-05-23)


### Features

* **import:** adiciona script de seed para clientes e corrige importação Lexxa dec8f86

### [0.1.9](///compare/v0.1.8...v0.1.9) (2026-05-15)

### [0.1.8](///compare/v0.1.7...v0.1.8) (2026-05-07)


### Features

* **Security:** Adicionado segurança para importação de planilhas e montante financeiro para produtos em estoque adicionados na aba financeiro. 4fb2a89

### [0.1.7](///compare/v0.1.6...v0.1.7) (2026-04-27)


### Features

* implementar cadastro rápido de cliente e metadados de produtos no estoque b4a3bb5

### [0.1.6](///compare/v0.1.5...v0.1.6) (2026-04-23)


### Features

* **stock:** implementar paginação server-side e busca expandida c271e24

### [0.1.5](///compare/v0.1.4...v0.1.5) (2026-04-17)


### Features

* **stock:** implementar importador Dexco e otimizar transações de lote 0bd4ad7

### [0.1.4](///compare/v0.1.3...v0.1.4) (2026-03-23)


### Features

* **sales:** implement internal commission calculation and order display 2bdc98e

### [0.1.3](///compare/v0.1.2...v0.1.3) (2026-03-20)


### Features

* **orders:** implement split payments and installment details c753db9

### [0.1.2](///compare/v0.1.1...v0.1.2) (2026-03-20)


### Features

* **dashboard:** implementa atalhos de módulos configuráveis e adiciona ícone de Ambientes fb91046

### 0.1.1 (2026-03-19)


### Features

* adiciona campo birthDate e padroniza máscaras de input 00b432f
* **admin:** implement super admin, module security and global user management c9c3a52
* **deploy:** production infrastructure, sentry fixes and UI improvements 4a59d92
* **erp:** melhorias de usabilidade, auditoria transparente e correções fiscais 5015b55
* **estoque/compras:** redesign detalhes produto e importação inteligente 31bc6e4
* **expenses:** Implement Accounts Payable module 1df5d85
* **finance:** add financial revenue reports and sales excel export efc6344
* **finance:** add simplified service invoices (NFS-e) module bb04587
* **finance:** implement Boletos module and integrate with Orders 2842ece
* **finance:** implement real financial reports and finish ERP core sales flow 08aa46a
* **fiscal:** implement basic NF-e emission, settings, and webhook integration ff09955
* **fulfillment:** automation for stock entry, allocation and order finalization f12f489
* implement retail flow, back-to-order, and enhanced order details af1da29
* Implement Super Admin Audit/Stats & End-to-End Flow Automation 5409588
* integração BrasilAPI e sistema de versionamento automático e adicao de ambientes no orcamento. c395ac8
* melhorias na gestão de entregas, estoque e refatoração do backend 92dcf64
* **monitoring:** integrate sentry for full-stack error tracking and tracing" -m "- backend: installed @sentry/node and @sentry/profiling-node. 4a075ee
* **occurrences:** integrate RMA with Purchase/Sales Orders and refine stock deduction 1d58aaa
* **orders:** implement order integration and partial delivery status 2b2d250
* Permissoões de pedido de compra faltantes 76006ac
* **pricing:** enhance pricing logic and add hierarchy helpers 56ab465
* Product import system, unified stock movements & sidebar reorganization 2a1063e
* **promotions:** implement product promotional campaigns module 0e3ebfe
* **purchases:** Implementação completa do módulo de Compras e Back-to-Order e36a578
* **quotes:** add customizations to template columns and logo uploads 371ed5b
* **quotes:** implement customizable quote template system a5fa50b
* **quotes:** implement live preview and fix template context issues 72a185b
* **retail:** implement lot selection in sales and logistics picking list e984a12
* **sales & admin:** add printable receipt, payment methods, and global store settings 050579e
* **sales:** Implement End-to-End Sales, PDF & Delivery Modules 6cec73d
* Stock Entry XML, Purchase Order Receiving, and Granular Permissions 0c94c77
* **stock+quotes:** enhance reservation logic, stock visibility and quote details 27c75ce
* **stock:** refactor stock movements, unify UI and clean terminology for retail 5827c22


### Bug Fixes

* **access:** implement comprehensive ModuleGuard protection and optimize stock routes e8430c2
* **access:** implement comprehensive ModuleGuard protection and optimize stock routes a00e167
* **auth:** prevent page reload on login failure and add show password toggle d9ddf5a
* **backend:** change logo upload response to return a relative /api/uploads/ URL so the frontend can natively proxy it without hardcoded API_URL variables 4fcff45
* **docker:** add coolify external network to compose for database resolution d87d323
* **docker:** add persistent volume for backend uploads to prevent data loss on redeploys c28affa
* **docker:** change frontend and backend healthcheck from CMD to CMD-SHELL syntax so wget doesnt fail to parse operators 9d1ad7e
* **docker:** clean up compose file for native coolify v4 port mapping e966178
* **docker:** correct frontend healthcheck port to match nextjs start script 46553f1
* **docker:** final coolify v4 config removing labels and fixing ports 5508886
* **docker:** inject coolify native labels and FQDN routers for traefik d701a9d
* **docker:** inject COOLIFY_CONTAINER_NAME into traefik router labels 78c9353
* **docker:** inject manual traefik port labels to bypass coolify ui bug 501a753
* **docker:** inject traefik labels for proper container routing in coolify e6fbc80
* **docker:** install wget in backend debian slim and map frontend healthcheck to root url f039bb3
* **docker:** remove fqdn host routers from traefik labels 26a1f9f
* **docker:** restore frontend build step in prod compose to prevent crash loop 25b8226
* **docker:** restore original working traefik port rules ad17857
* **docker:** update frontend traefik port mapping to 3001 7024ca0
* **frontend:** move quote templates to clinic dashboard context f835edb
