# Especificação do produto (v1)

> Documento de referência. Toda decisão aqui foi fechada com o dono do produto em 23/10/2026.
> Mudou uma regra? Atualize este arquivo no mesmo commit da mudança.

## 1. Visão

SaaS para vendedoras de papelaria personalizada (agendas, cadernos, planners com wire-o).
Cada vendedora tem uma loja acessada por link. A cliente final monta o produto, personaliza
e envia o pedido. A vendedora recebe o **PDF pronto para imprimir** e só imprime e monta.

**Princípio que guia tudo:** a vendedora não faz capa. Ela só imprime e faz o trabalho manual.

**Princípios secundários:** menor custo de operação; tudo funciona no celular e no computador;
nenhuma dependência que exija CNPJ (a plataforma opera no CPF do dono no início).

O pagamento da cliente final **não passa** pela plataforma. A plataforma só vende créditos à vendedora.

## 2. Glossário (PT → nome no código)

| Domínio             | Código              | Definição                                                       |
| ------------------- | ------------------- | --------------------------------------------------------------- |
| Loja                | `Store`             | Conta da vendedora + vitrine pública em `/{slug}`               |
| Vendedora           | `Seller` (user)     | Dona da loja                                                    |
| Cliente             | `Customer`          | Quem compra na loja (sem login)                                 |
| Produto             | `Product`           | Agenda, caderno, planner...                                     |
| Tamanho             | `ProductSize`       | Variante do produto com gabarito, tipo de capa e preço próprios |
| Gabarito            | `PrintSpec`         | Medidas de impressão de um tamanho (mm)                         |
| Capa (arte)         | `CoverArt`          | Imagem de fundo da biblioteca da vendedora (sem texto)          |
| Tema                | `Theme`             | Categoria de capas (ursinho, flores, escritório)                |
| Modelo pronto       | `Design`            | Capa + produto + layout de textos + opções padrão               |
| Regras do modelo    | `DesignRules`       | O que a cliente muda nos modelos prontos (do produto, herdadas) |
| Layout de texto     | `TextLayout`        | Conjunto de caixas de texto (até 5)                             |
| Caixa de texto      | `TextBox`           | Texto, fonte, cor ou degradê, tamanho, posição, tarja           |
| Tarja               | `TextBox.plate`     | Fundo opcional atrás do texto                                   |
| Degradê             | `TextBox.gradient`  | Texto em duas cores (`colorHex` → `toHex`) e direção            |
| Contracapa          | `BackCover`         | Peça de trás: imagem, "igual à capa" ou cor sólida              |
| Miolo               | `Interior`          | Páginas internas: sempre uma opção da vendedora                 |
| Envelope canguru    | `PocketEnvelope`    | Bolso interno: sempre uma opção da vendedora                    |
| Imagem da cliente   | `CustomerUpload`    | Imagem de capa enviada pela cliente (só no Faça você mesmo)     |
| Grupo de opções     | `OptionGroup`       | Arame, miolo, envelope canguru, contracapa...                   |
| Pedido              | `Order`             | Compra da cliente, com 1+ itens                                 |
| Item                | `OrderItem`         | Uma configuração única de produto + quantidade                  |
| Crédito             | `Credit`            | 1 crédito = 1 produto personalizado (configuração única)        |
| Extrato             | `CreditLedgerEntry` | Movimentação de crédito (auditoria)                             |
| Plano (mensal)      | `CreditPack`        | Inicial, Popular ou Escala: créditos que entram todo mês (§5.4) |
| Assinatura          | `Subscription`      | Preapproval do Mercado Pago: plano, situação, próxima cobrança (§5.5) |
| Mensalidade         | `payments.source = subscription` | Uma fatura da assinatura cobrada pelo Mercado Pago (§5.5) |
| Subir de plano      | `payments.source = upgrade` | Diferença proporcional paga na hora, créditos na hora (§5.5) |
| Folha               | `Sheet`             | A4 ou A3, onde as peças são impostas                            |
| Sangria             | `bleed`             | Excesso impresso além do corte                                  |
| Dobra               | `wrap`              | Excesso que dobra em volta do papelão (capa dura com dobra)     |
| Margem de segurança | `safetyMargin`      | Recuo interno do corte                                          |
| Área do arame       | `bindingZone`       | Faixa do lado da encadernação                                   |

Código, nomes de tabelas e identificadores em **inglês**. Toda interface em **português do Brasil**.

## 3. Regras de impressão (núcleo crítico)

Todas as medidas internas em **milímetros** (número decimal). Conversão para pixels/pontos só nas bordas
(renderização). `1 pol = 25,4 mm`, `1 pt = 25,4/72 mm`.

### 3.1 Gabarito (`PrintSpec`) por tamanho

| Campo                      | Padrão        | Observação                                                                                                                            |
| -------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `trimWidth` × `trimHeight` | A5: 155 × 215 | Tamanho final da capa                                                                                                                 |
| `coverType`                | —             | `flexible` \| `hard_flush` (dura com adesivo rente) \| `hard_wrap` (dura com dobra). **Fixo por tamanho**, configurado pela vendedora |
| `bleed`                    | 3 mm          | Para `flexible` e `hard_flush`                                                                                                        |
| `wrap`                     | 15 mm         | Para `hard_wrap` (substitui a sangria)                                                                                                |
| `safetyMargin`             | 5 mm          |                                                                                                                                       |
| `bindingSide`              | `left`        | `left` \| `top`                                                                                                                       |
| `bindingZone`              | 15 mm         | Espelhada automaticamente na contracapa                                                                                               |
| `sheet`                    | A4            | A4 (210 × 297) ou A3 (297 × 420)                                                                                                      |
| `printerMargin`            | 3 mm          | Margem não imprimível da impressora (ajuste avançado)                                                                                 |
| `blockThickness`           | 15 mm         | Espessura do miolo, só para o 3D                                                                                                      |

Presets de tamanho final (valores sugeridos — **validar com fornecedores**, todos editáveis):

| Preset        | Capa (mm)              |
| ------------- | ---------------------- |
| A5            | 155 × 215 (confirmado) |
| A6            | 112 × 153              |
| Colegial      | 177 × 245              |
| Universitário | 207 × 280              |
| A4            | 217 × 302              |

### 3.2 Geometria de uma peça (frente ou contracapa)

- **Caixa de corte** (`trim`): `trimWidth × trimHeight`.
- **Excesso** `e` = `bleed` (flexível/rente) ou `wrap` (dobra).
- **Caixa impressa** (`printBox`): corte expandido por `e` em todos os lados.
- **Área segura para texto**: corte recuado por `safetyMargin` em todos os lados e, no lado do arame,
  por `max(safetyMargin, bindingZone)`.
- **Frente**: arame no `bindingSide`. **Contracapa** (vista por fora): arame espelhado
  (`left` → direita; `top` → topo continua topo).
- Texto **nunca** sai da área segura. O editor desenha sangria/dobra, margem e área do arame sombreadas.

### 3.3 Imagem de fundo

- Enquadramento padrão **cover-fit** na `printBox` (preenche tudo, corta o excesso, centralizado).
- Ajuste manual opcional: zoom ≥ cover e deslocamento, sem deixar área sem imagem.
- **DPI efetivo** = menor entre `pxW / (larguraExibida_mm / 25,4)` e `pxH / (alturaExibida_mm / 25,4)`.
- **Abaixo de 150 DPI efetivos: aviso** (não bloqueia). De 150 a 300 imprime bem (300 = ideal); o aviso é só para
  imagem realmente pequena, não para exigir arquivo enorme (uma imagem comum de ~1500 px passa no A5 e no universitário). Pedido chega marcado "⚠️ imagem em baixa resolução".
- No PDF: imagem reamostrada para **300 DPI** efetivos se estiver acima; mantida como está se abaixo (nunca
  ampliada). Vai embutida **sem perda (PNG)** quando o PNG não passa de 1,5× o JPEG (arte, ilustração: o
  normal); senão (foto, textura) em **JPEG qualidade 97, 4:4:4** (diferença invisível na impressão).
  Conferido de ponta a ponta por `pnpm -F @capaki/worker audit:qualidade` (DPI e PSNR da imagem dentro do
  PDF, e medidas de cada tamanho com o PDF rasterizado a 300 DPI).
- Cor: **sRGB**. Nunca converter para CMYK (impressão em Epson jato de tinta). Perfis ICC de entrada são
  convertidos para sRGB.

### 3.4 Contracapa

Opções da vendedora (grupo especial de opções): imagem da biblioteca de contracapas, "igual à capa"
(mesma imagem, sem textos) ou cor sólida. Mesmo enquadramento e mesmas regras de DPI.
**Contracapa não leva texto** no MVP.

### 3.5 Arquivo de impressão (um PDF por pedido)

- **O PDF tem só as folhas de impressão** (capa e contracapa montadas pela cliente), sem ficha do pedido.
  Os dados do pedido — cliente, total e, por item, produto, tamanho, tipo de capa, quantidade, todas as opções
  (miolo, arame, marca-página, contracapa...), textos e avisos — ficam no detalhe do pedido no painel.
- **Folhas de impressão** no tamanho da folha do gabarito:
  - peças impostas automaticamente (aproveita a folha quando cabe mais de uma; rotação 90° permitida);
  - cada item gera `quantidade × (frente + contracapa)` peças;
  - **marcas de corte** (afastamento 3 mm, comprimento 5 mm, fio fino preto) fora da `printBox`;
  - **legenda** pequena fora da área de corte: `#1234 · item 2/3 · Ana Clara · frente`;
  - **régua de conferência** (ex.: 50 mm) fora da área de corte em cada folha;
  - tudo dentro da área imprimível (`sheet` − `printerMargin`).
- Se a peça + marcas não cabe na folha do gabarito: **o gabarito mostra erro e exige A3** para aquele tamanho.
- 300 DPI, sRGB, fontes embutidas (subset), texto vetorial.
- Download alternativo **por item** no painel.
- **A prévia do navegador e o PDF usam a mesma geometria em mm e as mesmas métricas de fonte.**
  Divergência entre os dois é bug crítico.

### 3.6 Folha de teste (calibração)

PDF baixável no primeiro uso: régua de 100 mm nos dois eixos + retângulo da área de corte do tamanho
escolhido + instruções ("imprimir em tamanho real / 100%, desligar 'ajustar à página'").

## 4. Loja pública (cliente final)

### 4.1 Acesso

- URL: `dominio.com.br/{slug}`. **Sem vitrine de lojas** (não é marketplace). A cliente só chega pelo link.
- Visual **igual para todas as lojas** (como iFood). A vendedora personaliza: **nome, foto de perfil, banner**.
- Rodapé discreto "Feito com [plataforma]" → landing para vendedoras.
- **Navegador interno do Instagram/Facebook** detectado pelo user agent → modal:
  "Para a melhor experiência, vamos abrir esta loja no seu navegador. Deseja seguir?"
  [Abrir no navegador] · continuar aqui.
  - Android: redireciona via `intent://` para o Chrome.
  - iPhone: tenta abrir no Safari; se não der, mostra passo a passo (⋯ → Abrir no navegador) + "copiar link".
  - "Continuar aqui": funciona normalmente, com rascunho salvo.
- WhatsApp já abre no navegador do sistema; nada especial.

### 4.2 Fluxo

1. Escolhe o **produto** (agenda, caderno, planner...). **Busca na loja inteira** (`/{slug}?q=`): acha
   produtos (nome/descrição) e modelos prontos de **todos** os produtos ("minimalista" traz de cadernos a
   banners; "agenda minimalista" só os da agenda). Cada termo precisa aparecer no nome do produto, no nome da
   capa ou num tema dela; sem acento/caixa, com radical simples (plural, diminutivo: "urso" acha "Ursinhos").
2. Escolhe entre **Explorar modelos prontos** (customizáveis) ou **Faça você mesmo**. O cartão do "Faça você
   mesmo" lista o que a cliente escolhe naquele produto: qualquer uma das N capas da loja ou a foto dela, os
   tamanhos e cada grupo de opções ("4 cores de arame", "3 elásticos", "Miolo: 3 opções"...).
3. **Modelos prontos**: catálogo da vendedora por **temas**, com **destaques** do produto no topo.
   Temas (categorias) aparecem como blocos com miniatura (primeiro modelo do tema) e quantidade. Cada modelo
   aparece como **mini 3D** (capa com os textos do modelo, bloco de folhas, o arame escolhido pela vendedora e os
   materiais que aparecem com o caderno fechado — **elástico** e **fita de marcação** —, na cor do modelo (a escolhida,
   senão a padrão do produto, só entre as que o modelo deixou marcadas; sem nenhuma, não aparece), em
   perspectiva; sem WebGL). Antes dos modelos, o card **"Explorar todas as capas da categoria"** (ou "todas as
   capas" sem filtro) abre o "Faça você mesmo" com as capas daquela categoria (`?modo=diy&tema=`), com o
   atalho "Todas as capas". **Busca dentro do
   produto** (`?q=`, combina com o tema) pelos mesmos critérios da busca da loja.
   Cada modelo abre com textos já posicionados; selo/botão "Personalizar".
   O modelo pronto é **ponto de partida**: o quanto a cliente muda vem das **especificações do produto**
   (§6.4, "O que a cliente muda nos modelos prontos"), que **todos os modelos do produto herdam**. Padrão:
   totalmente personalizável — troca, move, adiciona e apaga textos, muda fonte, cor, tamanho e tarja, ajusta
   o enquadramento e escolhe todas as opções (arame, miolo, envelope canguru, contracapa...), sempre entre o que
   a vendedora cadastrou. A vendedora pode restringir: **só as palavras** (troca o texto das caixas, sem mover
   nem mudar fonte/cor/tamanho, sem caixa nova), **textos fixos** (caixa com cadeado: a cliente vê e não
   mexe), **enquadramento travado** e **opções fixas** (o grupo vai com o padrão da vendedora; a loja mostra
   "Neste modelo a loja já escolheu esta opção"). O servidor confere tudo no envio. A capa é a da vendedora
   (o servidor confere que é a arte do modelo) e a cliente **não sobe arquivos próprios**. Painel e loja deixam
   clara a diferença para o "Faça você mesmo" (que não segue essas regras).
4. **Faça você mesmo**: a cliente constrói o produto **do zero**. Para a capa, escolhe entre
   **todas as capas da biblioteca da vendedora** (sem layout pronto) ou **sobe a própria imagem de capa**
   (substitui a capa da vendedora; ajusta zoom/enquadramento). Adiciona textos livremente na capa.
   Todo o resto (arame, miolo, envelope canguru, contracapa...) são sempre os materiais da vendedora: a cliente
   **não envia** miolo, envelope nem outro arquivo além da capa. A diferença para o modelo pronto é só essa
   liberdade de escolher qualquer capa ou trazer a dela.
5. Escolhe **tamanho** e **opções** (arame, contracapa, miolo, ...). Padrões da vendedora pré-selecionados.
   **Acessórios são opcionais**: nos grupos **envelope canguru**, **marca-página** e **elástico** a cliente pode
   escolher "sem" (chip "Sem envelope canguru" / "Sem marca-página" / "Sem elástico"), mesmo com o padrão da
   vendedora já marcado. Escolher "sem" tira o acessório do 3D, e o item, o pedido, o painel e o resumo do PDF
   mostram "Sem elástico" (sem cor). Arame, tamanho, tipo de capa, contracapa, miolo e os grupos informativos
   continuam obrigatórios (o servidor recusa "sem" neles). A vendedora **não** marca acessório como obrigatório
   (MVP): todo grupo de acessório é opcional para a cliente.
6. Personaliza textos e vê prévia **2D** (edição) + **3D** (visualização ao vivo).
7. Define **quantidade**, adiciona ao carrinho; pode montar vários itens.
8. **Finalizar**: só aqui pede **nome e WhatsApp**, com o aviso
   "O pagamento e a entrega são combinados diretamente com a vendedora."
9. Tela de sucesso: "Pedido #1234 enviado" + botão **"Falar com a vendedora no WhatsApp"**
   (`wa.me` com mensagem pronta: número, itens, total, link de acompanhamento) + link de acompanhamento
   + **"Salve o link do pedido"** (copiar link / enviar para mim no WhatsApp). O pedido entra em
   **"Meus pedidos"** deste aparelho (§4.7).

### 4.3 Editor de capa

- Até **5 caixas de texto** por capa (todas as ferramentas valem no modelo pronto, no "Faça você mesmo" e no
  painel — §4.2). Cada uma: texto, fonte, cor, tamanho, posição (arrastar), alinhamento,
  **tarja** opcional (com/sem, cor, opacidade, cantos arredondados).
- Cor do texto: **uma cor** ou **degradê** (aba "Cor" → "Uma cor | Degradê"). O degradê vai de uma primeira a uma
  segunda cor, na direção escolhida — da esquerda para a direita, de cima para baixo ou na diagonal —, ao longo da
  linha escrita (não da caixa inteira: nome curto também mostra as duas cores). Há degradês prontos e as duas cores
  podem ser trocadas. Editor, 3D, miniatura e PDF desenham o mesmo degradê (`textGradient` do motor; sRGB, sem
  CMYK). No modelo pronto, o degradê faz parte da aparência que a vendedora define (§6.6).
- Caixa presa à área segura (arrastar e redimensionar respeitam o limite).
- Tamanho do texto mudado **direto na capa**: bolinha no canto da caixa selecionada (puxar para fora aumenta,
  para dentro diminui) ou pinça com dois dedos; letra e largura da caixa mudam juntas. Sem controle deslizante.
- Na loja a cliente vê a capa **limpa**: sem linhas de corte nem de área segura e sem rótulos técnicos. As áreas
  restritas ficam escurecidas e com nomes que ela entende: "Perímetro do arame" e, na capa dura, "Esta parte vai para
  trás da agenda/do caderno/do planner/do produto" (dobra; na capa mole, "Esta parte é cortada"), com legenda abaixo
  da capa. As marcas técnicas (corte, área segura, área do arame, dobra/sangria, legenda) ficam no painel.
- Texto longo: fonte reduz sozinha até um mínimo legível; abaixo disso, aviso e não deixa extrapolar.
- Funciona com toque no celular.
- Fontes exibidas escritas com o próprio texto da cliente.
- Imagem da cliente na capa: JPG, PNG, HEIC (conversão automática), até 25 MB, **uma por capa, só como
  fundo**, aviso de DPI < 150, caixa obrigatória "tenho direito de usar esta imagem".
- A imagem da capa é o **único arquivo** que a cliente envia: miolo, envelope canguru e demais opções são sempre
  os materiais da vendedora.
- Nenhuma proteção anti-print. Imagens servidas em versão otimizada para web (desempenho), originais
  só no servidor.

### 4.4 Prévia 3D

- 3D básico de site: modelo **paramétrico** gerado das medidas do gabarito (capa, contracapa, espessura do
  miolo) e do que a cliente escolheu:
  - **Arame**: wire-o (dois fios por laço) ou espiral (um fio), com o diâmetro e o passo do arame cadastrado,
    na cor escolhida, passando pelo centro dos furos da capa e da contracapa. Arame fino demais para o miolo
    cresce até envolver capas + páginas.
  - **Envelope canguru** (grupo próprio, com cor): bolso por dentro da capa da frente (aparece ao abrir), na
    cor escolhida; **envelope estampado** mostra a arte que a vendedora subiu na frente do bolso.
  - **Marca-página**: fita saindo por baixo do miolo, na cor escolhida.
  - **Elástico**: faixa paralela à lombada, perto da borda de abertura; fechado abraça o caderno. Ao abrir, solta
    logo no início do movimento (fica só na contracapa); ao fechar, só volta a abraçar quando a capa termina de
    fechar.
  - Acessório com "sem" escolhido (§4.2) não aparece no 3D.
  - Tipo de capa muda a espessura da capa (flexível × papelão).
- A cliente gira com o dedo/mouse. **Cada toque avança uma camada**, com animação de folha virando:
  1. abre a capa; 2. **envelope canguru informativo** (se escolhido); 3. **contracapa** (se o produto tem o
  grupo contracapa; mostra a arte escolhida); 4. página dupla com a imagem
  imagem do miolo escolhido que a vendedora subiu (página dupla; imagem em pé = a mesma página dos dois
  lados; genérica pautada se ela não subiu). O toque seguinte
  **fecha** o livro (as folhas voltam junto com a capa) e a câmera volta para a capa. Botão "x" fecha a
  qualquer momento.
- O envelope de produtos antigos (sem o grupo próprio de envelope) e um calendário antigo são grupos **informativos**
  reconhecidos pelo nome do grupo ("canguru"/"envelope", "calend..."); não há mais grupo "Calendário": o tipo de
  página (1 dia, 2 dias, sem datas...) é a **categoria do miolo**. Opção cujo nome começa com "Sem",
  "Não" ou "Nenhum" conta como não escolhida. Essas folhas do 3D são ilustrativas (genéricas), não o
  conteúdo impresso. Se o produto tem o grupo próprio de envelope, o envelope aparece só como o bolso.
- Texturas atualizadas ao vivo a partir da prévia 2D.
- Sem WebGL ou aparelho fraco: mostra só o 2D.
- Fora do MVP: folhear as páginas do miolo uma a uma.

### 4.5 Preço

- Vendedora define preço **por produto e tamanho**. Opções não alteram preço.
- Loja mostra preço por item (preço × quantidade) e total do pedido. Sem frete e sem cupom.

### 4.6 Antispam

- Cloudflare Turnstile (invisível) no envio.
- Máximo **3 pedidos pendentes por WhatsApp ou IP**; teto de **50 pendentes por loja**.

### 4.7 Acompanhamento

- Página por link secreto (sem login): status atual e itens.
- Enquanto "aguardando aprovação" ou "aguardando créditos": botão **"Cancelar e corrigir"** →
  cancela e reabre o rascunho preenchido. Depois de aprovado, a cliente não cancela (fala com a vendedora).

**Meus pedidos** (`/{slug}/pedidos`, sem login):
- Atalho "Meus pedidos" no topo da loja, ao lado do carrinho (também no cabeçalho da página de acompanhamento
  e na tela de sucesso).
- A lista mora **no aparelho** (localStorage, uma por loja, até 30 pedidos; chave `capaki:my-orders:v1:{storeId}`):
  token secreto, número, data e total. Nada de nome/WhatsApp. Entra um pedido quando a cliente o envia ou
  quando abre o link de acompanhamento naquele aparelho (assim, quem pediu pelo navegador do Instagram recupera
  o pedido abrindo o link salvo em outro navegador). Se o armazenamento estiver bloqueado, a loja funciona
  normalmente, só sem a lista.
- O **status atual** vem do servidor: a página manda os tokens; o servidor devolve número, status, data, total,
  itens resumidos e miniatura **só dos tokens que existem e são desta loja**. Não há busca de pedidos por
  telefone, nome ou número.
- Estados: em andamento / entregue / encerrado (recusado, cancelado, expirado: mostra o aviso do status) /
  **não encontrado** (pedido apagado — §7, loja encerrada — ou link de outra loja). Qualquer um pode ser
  **removido da lista** (só o atalho sai do aparelho; o pedido continua com a loja).
- **"Salvar link"** em cada pedido ativo (e na tela de sucesso e na página de acompanhamento): copiar o link
  ou abrir o WhatsApp com a mensagem pronta para a cliente mandar para si mesma.
- Perdeu o link e não tem a lista: "Pedir o link à loja" (WhatsApp da vendedora, que vê o link no pedido).
  Recuperação automática por WhatsApp + número do pedido fica **fora do MVP** (exigiria verificação do
  número, p.ex. código por WhatsApp, que é serviço pago).

### 4.8 Loja de demonstração (Capricha)

Uma loja de verdade da própria plataforma, `/capricha` (`NEXT_PUBLIC_DEMO_STORE_SLUG`; criada/recriada com
`pnpm demo:capricha`: Agenda 2027, Caderno e Planner semanal; capas da marca nos temas Capricha, Listras e
Bolinhas; modelos prontos; banner só com o nome "Capricha"; foto com o ícone da Capricha centralizado). Serve
para a **vendedora** ver a loja como a cliente dela vê, antes de comprar.

- **Na landing**, a seção "Entre na loja como a sua cliente entraria" (no lugar do estúdio ilustrativo): título,
  um texto curto e o botão **"Abrir a loja de demonstração"**. Sem a variável, volta o estúdio ilustrativo.
- **Na loja**: é uma loja normal, só que da Capricha (sem faixa de aviso); só não tem "Falar com a loja" (o WhatsApp
  dela não é de ninguém). Modelos, faça você mesmo, editor, 3D e carrinho funcionam como em qualquer loja.
- **Sem pedido real**: no carrinho, no lugar de nome, WhatsApp e "Enviar pedido", aparece "Aqui a sua cliente
  enviaria o pedido" e o botão **"Quero minha loja assim"**. O servidor também recusa qualquer envio para essa loja
  (nada é gravado, nenhum crédito sai).
- "Quero minha loja assim" leva a `/comecar?origem=loja-demo`: contato primeiro (§5.4.1), com origem
  **"Loja demo"** em Admin → Contatos.
- O link `capricha` é reservado: nenhuma vendedora pode escolhê-lo.

## 5. Pedidos e créditos

### 5.1 Unidade de cobrança

**1 crédito = 1 produto personalizado** = uma configuração única (capa/fundo + textos + todas as opções).
- 2 agendas que só mudam a cor do ano = 2 créditos.
- 30 agendas idênticas (quantidade 30) = 1 crédito.

### 5.2 Estados do pedido

```
            ┌──────────────── cliente cancela ────────────────┐
envio ──► aguardando_creditos ──(recarga, FIFO)──► aguardando_aprovacao ──aprova──► aprovado ──► em_producao ──► entregue
   │             │ 7 dias                                │ 7 dias / recusa
   │             ▼                                       ▼
   └──(saldo ok)─► aguardando_aprovacao            expirado / recusado / cancelado
```

- **Envio com saldo disponível** (`saldo − reservado ≥ créditos do pedido`): reserva os créditos →
  `aguardando_aprovacao`.
- **Envio sem saldo**: `aguardando_creditos` (sem reserva), limite de ~**10 itens em espera por loja**.
  Acima do limite, a loja recusa o envio com "esta loja não está aceitando pedidos no momento" + WhatsApp.
- **Recarga**: pedidos em espera recebem reserva por ordem de chegada → `aguardando_aprovacao`.
- **Aprovar** (vendedora, depois de receber o pagamento): consome a reserva e gera o PDF.
- **Recusar / cancelar / expirar (7 dias sem aprovação)**: libera a reserva.
- A loja nunca apaga nada por falta de crédito.

### 5.3 Correções

- A vendedora pode **editar qualquer item, quantas vezes quiser, de graça**, antes ou depois de aprovar;
  o PDF é refeito e as versões ficam no histórico.
- A cliente corrige cancelando e refazendo (enquanto pendente).

### 5.4 Planos mensais

Decisão do dono (2026-11-11): a vendedora **assina um plano mensal**; todo mês entram os créditos do plano.

| Plano      | Créditos por mês | Preço por mês | Por produto | Economia |
| ---------- | ---------------- | ------------- | ----------- | -------- |
| Inicial    | 30               | R$ 89,90      | R$ 3,00     | —        |
| Popular ⭐ | 80               | R$ 159,90     | R$ 2,00     | 33%      |
| Escala     | 400              | R$ 599,00     | R$ 1,50     | 50%      |

- Economia = desconto no preço por produto em relação ao Inicial, arredondado (`packDiscountPercent`).
  O Popular é o plano em destaque. Na landing e nas telas de compra, o **preço por produto** continua sendo o
  número principal; o preço por mês aparece junto ("R$ 159,90/mês").
- **Créditos que sobram acumulam**: continuam no saldo no mês seguinte e depois de cancelar o plano (nunca expiram
  enquanto a conta existir).
- **Cobrança só no cartão de crédito**, desde o primeiro mês: **assinatura do Mercado Pago** (API de Assinaturas,
  `/preapproval` sem plano associado, pesquisa técnica §14.1), com o cartão digitado no **Card Payment Brick** dentro
  do Capricha (sem redirecionar). Quem cobra todo mês é o Mercado Pago. A plataforma nunca toca em dados de cartão:
  recebe um token de uso único (nunca guardado nem reutilizado) e guarda só bandeira e final. Sem Pix nem boleto.
- **Sem créditos avulsos.** Acabaram antes do fim do mês: **sobe de plano na hora** (§5.5), como em qualquer
  plataforma. Enquanto isso, os pedidos novos ficam em espera (§5.2).
- **Extrato** de toda movimentação: mensalidade do plano, troca para plano maior, reserva, liberação, consumo,
  ajuste manual (com motivo), bônus do cupom.
- **Sem créditos de cortesia no cadastro.** A loja só é criada depois do primeiro mês pago (§5.4.1).
  O admin pode conceder créditos por ajuste manual (§9).

### 5.4.1 Loja só depois do primeiro mês pago

Decisão do dono: a vendedora **assina um plano antes de criar/montar a loja** (quem já pagou termina a loja).
Na landing, todo "Criar minha loja" pede primeiro o contato (e-mail e WhatsApp, `/comecar`) e segue para a conta e
os planos. Motivo: montar a loja dá trabalho, e quem já pagou
tem motivo para terminar. **Única exceção**: o convite individual de mês grátis (§5.4.4).

- **Fluxo**: "Criar minha loja" (ou um plano em `#precos` → `/escolher-pacote?pacote=`) → **deixa e-mail e
  WhatsApp** (`/comecar`) → cria conta → escolhe o plano (se ainda não escolheu) e **assina no cartão de crédito**
  (Card Payment Brick; a assinatura do Mercado Pago cobra o primeiro mês na hora e os seguintes todo mês; em
  desenvolvimento, cartão de teste simulado) → **só com o primeiro pagamento aprovado** cria a loja (nome, link, WhatsApp) → os créditos do plano entram no
  extrato da loja nova e o plano fica ativo → tutorial obrigatório (§6.2.1).
- **Contato primeiro (remarketing)**: a primeira coisa ao tocar em **"Criar minha loja"** (ou num pacote) é informar
  só o e-mail e o WhatsApp (`/comecar`), antes da conta e de comprar créditos: quem desiste já demonstrou interesse.
  O `/cadastro` sem esse contato manda para lá; tocar num pacote depois de já ter deixado o contato vai direto ao
  cadastro. `leads.source`: `criar-loja`, `pacote` ou `loja-demo` (§4.8). Fica na tabela `leads` (um por e-mail, o mais
  recente vale; pacote escolhido e origem), que só o sistema/admin lê. O cadastro já vem preenchido com esse e-mail e
  WhatsApp. Ao criar a conta com o mesmo e-mail, o contato é ligado à conta (`leads.user_id`). Admin →
  **Contatos** lista quem ainda não assinou (o público da reconquista, §5.4.3) e baixa a planilha (CSV). O texto da tela
  avisa o uso (terminar a loja e novidades/ofertas, dá para pedir para sair) e a Política de Privacidade cita.
  Antirrobô sem captcha: até 8 envios a cada 10 min por IP e um campo-isca escondido. Retenção: o contato é apagado
  depois de **12 meses sem nova interação** (`cron.cleanup`); pedido de saída pelo e-mail de privacidade.
- **Tudo em `/painel/comecar`** enquanto não há loja (o `/painel` sem loja leva para lá):
  - sem assinatura: "Escolha seu plano mensal" (o escolhido na landing marcado), o cupom (§5.4.2) e o cartão (Brick);
    o botão "Assinar Popular · R$ 159,90/mês" cria a assinatura no Mercado Pago (`status: authorized`, cobra o
    primeiro mês na hora). A tela diz o que acontece: hoje X e N créditos; depois X todo mês na mesma data; o que
    sobra continua; cancela quando quiser;
  - assinatura criada e primeira cobrança ainda sem resposta: "Processando pagamento…", com atualização automática
    (a tela também consulta o Mercado Pago, no máximo a cada 15 s, caso o webhook atrase);
  - recusado (o Mercado Pago recusou o cartão ou a primeira fatura): "O cartão foi recusado. Nenhum valor foi
    cobrado" e os planos de novo; a assinatura recusada é cancelada (`first_charge_failed`);
  - aprovado: o formulário da loja, com "X créditos vão entrar na sua loja".
- **Modelagem**: a assinatura (`subscriptions`) e o pagamento do primeiro mês ficam com a **usuária**
  (`store_id` nulo, `user_id` preenchido; `payments.source = subscription`, uma linha por fatura; RLS própria: só a usuária vê os pagamentos sem loja dela, contexto `app.user_id`). Webhook aprovado
  de pagamento sem loja só marca `approved` (nenhum crédito ainda). **Criar a loja**, numa transação: trava os
  pagamentos sem loja da usuária, exige ao menos um aprovado (senão recusa: `payment_required`), cria a loja, passa
  **todos** os pagamentos sem loja dela para a loja nova e credita cada aprovado com um lançamento `purchase` (o
  índice único por pagamento no extrato impede duplicar). Pendentes passam para a loja e são creditados pelo webhook
  normalmente. Dois pagamentos aprovados antes da loja = os dois entram. Pagamento aprovado e "não usado" =
  aprovado com `store_id` nulo. Regra pura em `packages/domain` (`storeCreationGate`).
- **Plano**: ao criar a loja, a assinatura da usuária passa para a loja junto com os pagamentos (já ativa, com a
  próxima cobrança que o Mercado Pago informou).
- **No servidor**: a criação da loja é recusada sem pagamento aprovado não usado (não é só a tela que esconde),
  a não ser com um convite de mês grátis aberto usado pela própria conta (§5.4.4).
  Uma loja por usuária (índice único).
- **Lojas existentes e de teste/seed** continuam como estão: sem plano, assinam pela tela de Créditos quando quiserem.
  A renovação automática antiga (cartão salvo) foi removida na migração `0019_assinatura_mercado_pago`.

### 5.4.2 Cupom de criadora

Criadoras de conteúdo divulgam um **cupom** (letras maiúsculas e números, ex.: `MARI10`). Na **primeira compra** da
pessoa (a assinatura), o cupom dá **+10 créditos de bônus, uma vez, em qualquer plano**; o preço não muda e as
mensalidades seguintes não têm bônus.

- **Onde**: na escolha do plano da primeira compra (`/painel/comecar`), "Tenho um cupom de criadora" → campo +
  "Aplicar". O que ela digita vira maiúsculo, sem espaços nem acentos ("mari 10" → `MARI10`). "Aplicar" confere na
  hora e mostra "Cupom MARI10, de Mariana, aplicado: +10 créditos de bônus". O link `/painel/comecar?cupom=MARI10` já
  vem com o cupom aplicado. O servidor confere de novo ao assinar, **antes de criar a assinatura no Mercado Pago**; cupom
  recusado mostra o motivo no campo (nada é cobrado).
- **Válido** = cadastrado pelo admin, **ativo** e a pessoa **nunca teve compra aprovada** (nem loja). Senão:
  "Esse cupom não existe ou não está mais valendo" / "O cupom de criadora vale só na primeira compra".
- **Modelagem**: `creator_coupons` (código único, criadora, bônus, ativo; só sistema/admin lê). O pagamento guarda
  `coupon_code` e `coupon_bonus_credits`. O bônus entra no extrato como lançamento próprio **`coupon_bonus`**
  ("Bônus do cupom", motivo `Cupom MARI10`) junto com os créditos do pacote: ao criar a loja (e "X créditos vão entrar"
  já soma o bônus) ou pelo webhook, se o pagamento for aprovado depois. **Um bônus por loja** (índice único
  `credit_ledger_coupon_bonus_key`): duas compras com cupom antes da loja dão um bônus só.
- **Admin → Cupons** (§9): criar (código + criadora) e desativar/reativar (o código não muda); ranking por compras
  aprovadas no período (30 dias, 90 dias, desde o início): compras, receita, lojas criadas, aguardando pagamento,
  última compra e o cupom que mais vende. Cada cupom abre a lista de quem comprou (loja, e-mail, pacote, valor,
  situação). Estornos não contam como compra. Só a primeira assinatura conta (mensalidades não).

### 5.4.3 Reconquista (quem deixou o contato e não assinou)

Quem deixou e-mail e WhatsApp (§5.4.1) e **não assinou** (nenhum pagamento aprovado, com ou sem conta criada) é
o público da reconquista. Sem insistência: poucas mensagens, espaçadas.

- **E-mails automáticos** (worker `cron.winback`, a cada 15 min; Resend), contados a partir do contato:
  **1 hora** ("sua loja ficou pela metade"), **1 dia** (a dor: pedido montado no WhatsApp, capa refeita),
  **1 semana** (a oferta) e **2 semanas** (a oferta de novo, "último lembrete"). Depois, nada. Se o worker ficou
  parado e mais de um venceu, vai só o mais recente. Contatos com mais de 21 dias não entram (a base antiga
  não recebe de uma vez; os contatos anteriores a esta regra foram marcados como já concluídos).
  `leads.winback_step` guarda o último enviado; o envio é reservado antes (sem duplicar) e devolvido se falhar.
- **Para na hora** em que a pessoa assina (pagamento aprovado) ou pede para sair. Todo e-mail tem
  "Não quero mais receber" (`/contato/sair/{id}`, confirma com um botão) e `List-Unsubscribe` de um clique
  (`POST /api/contato/sair/{id}`). `leads.unsubscribed_at`.
- **Oferta**: **15% de desconto no primeiro mês**, em qualquer plano. Não é cupom nem código (não se confunde com o
  cupom de criadora, §5.4.2, que dá créditos): fica ligada ao contato (`leads.offer_expires_at`), vale **7 dias**
  a partir de cada e-mail que a traz e é aplicada sozinha na escolha do plano (`/painel/comecar` mostra o desconto,
  "R$ X no 1º mês, depois R$ Y/mês"). Acumula com o cupom de criadora (desconto no preço + créditos de bônus).
  Créditos do plano inteiros. Modelagem: a assinatura nasce com `subscriptions.intro_price_cents` e o Mercado Pago
  cobra esse valor na primeira fatura; aprovada, `intro_price_cents` vira null e o valor da assinatura sobe para
  `price_cents` (mesmo mecanismo de `amount_sync_pending`, §5.5). O servidor confere a oferta ao assinar.
- **Link dos e-mails** `/volta/{id}`: lembra o contato no navegador e leva ao cadastro (já preenchido), ao login
  (quem já tem conta) ou à escolha do plano.
- **WhatsApp manual de um toque**: em Admin → Contatos, cada pessoa que não assinou tem "Mandar mensagem", que
  abre o WhatsApp (número da Capricha) com o texto pronto (e o desconto, se ativo) e o link. Sem envio automático
  (a API da Meta é paga por mensagem). A lista mostra a situação (sem conta / conta sem plano / assinou), quantos
  e-mails foram e quem pediu para sair.
- **Quem usou um convite de mês grátis** (§5.4.4) não recebe a reconquista (já está montando a loja de graça).

### 5.4.4 Convite de mês grátis (primeiras vendedoras)

Para as primeiras vendedoras com quem o dono conversa: **30 dias grátis, sem cartão, com 80 créditos** (os do
Popular). Não é link aberto nem cupom: cada convite é **individual e de uso único**, criado pelo dono para uma pessoa.

- **Admin → Convites** (§9): "Para quem é" (nome livre, só o dono vê, ex.: "Mari, ateliê de BH") → "Criar convite"
  mostra o link `/convite/{token}` (12 caracteres aleatórios) com "Copiar link" e "Mandar no WhatsApp" (texto pronto).
  Convite ainda não começado pode ser **cancelado**. Lista com a situação de cada um: *Enviado* (ninguém usou),
  *Montando a loja* (etapas feitas, se já tem produto, prazo), *No mês grátis* (dias restantes), *Assinou*, *Acabou sem
  assinar*, *Venceu*, *Cancelado*; a loja, o e-mail da conta e os pedidos recebidos. Números: enviados sem uso,
  montando, no mês grátis, assinaram (e % de quem começou).
- **O link** (`/convite/{token}`, sem indexar): "Você ganhou um mês grátis", o que ela ganha e "Monte a loja até
  DD/MM". "Quero meu mês grátis" guarda o convite num cookie e segue o caminho normal: contato (§5.4.1) → cadastro →
  primeiro uso; as telas de contato e cadastro mostram "Convite de 30 dias grátis". Quem já está logada vai direto ao
  primeiro uso; link já usado leva ao login. Convite vencido/cancelado/inexistente: tela explicando e "Conhecer a
  Capricha".
- **Uso único**: no primeiro uso (`/painel/comecar`), o convite do cookie fica ligado à conta (`claimed_by_user_id`).
  Outra conta com o mesmo link: "Esse convite já foi usado por outra conta". A mesma pessoa pode abrir de novo.
- **Loja sem pagar**: com o convite aberto ligado à conta, o primeiro uso mostra direto "Sua loja" (sem planos), com
  "Convite de 30 dias grátis, sem cartão. Os 80 créditos entram quando a loja ficar pronta… até DD/MM". A loja nasce
  **sem créditos** e ligada ao convite (na mesma transação; o servidor confere o convite).
- **Prazo de 7 dias** (da criação do convite) para a loja ficar pronta. Depois disso o convite **vence**: quem não usou
  não usa mais, e quem criou a loja fica com ela, sem créditos, como uma loja sem plano. O dono vê onde ela parou e
  pode criar um convite novo; aberto por quem já tem loja (sem plano pago e sem outro mês grátis), ele fica ligado à
  loja existente (e começa na hora se ela já estiver pronta).
- **O mês grátis começa quando a loja fica pronta**: tem **produto** e ela **concluiu o tutorial guiado** (§6.2.1, o caminho obrigatório das lojas novas) ou chegou à
  etapa **"Loja no ar"** do primeiro uso (§6.2), dentro do
  prazo. Nesse momento: `started_at`, `ends_at` = +30 dias, **+80 créditos** (lançamento `trial_credit`, "Mês grátis
  (convite)") e os pedidos em espera são liberados. Um mês grátis por loja (índice único). Loja com plano pago não usa
  convite.
- **Durante**: aviso no Início e em Créditos: "Mês grátis: faltam N dias (até DD/MM)… Se assinar antes, o que sobrar
  dos créditos continua com você" e "Ver planos". Antes de começar: "Seu mês grátis começa quando a loja ficar
  pronta… até DD/MM" e "Continuar montando". E-mails **7 dias antes** e **no último dia** (worker `cron.trials`, de hora
  em hora; um de cada, reservado antes de enviar), com "Escolher meu plano".
- **Assinar** (pela tela de Créditos, como qualquer loja sem plano): os créditos do convite que sobraram ficam.
- **Fim sem assinatura**: sai o que sobrou dos créditos do convite (lançamento `trial_expired`, "Fim do mês grátis",
  no máximo os 80; os reservados por pedidos já enviados seguem o caminho normal). A loja **continua no ar** e os
  pedidos novos ficam em espera (§5.2) até ela assinar. Aviso: "Seu mês grátis acabou…" e "Escolher plano".
- **Modelagem**: `trial_invites` (token único, nome, criado por, `expires_at`, `claimed_by_user_id`/`claimed_at`,
  `store_id`, `trial_credits`, `started_at`/`ends_at`/`ended_at`, `reminded_step`, `revoked_at`). Sistema/admin leem
  tudo; a usuária só vê o convite que ela usou (política `trial_invites_claimant`, contexto `app.user_id`). Regras puras
  em `packages/domain/src/trial.ts`.

### 5.5 Plano mensal (assinatura, mensalidade, troca e cancelamento)

Cada loja tem no máximo uma assinatura viva (`subscriptions`, índice único por usuária fora de `cancelled`): um
**preapproval do Mercado Pago sem plano associado** (pesquisa técnica §14.1), mensal, no cartão de crédito. Regras
puras em `packages/domain/src/subscription.ts`; integração em `packages/orders/src/subscription/`.

- **Situações** (`subscriptions.status`): `pending`/`authorized` (criada, primeira cobrança sem resposta: "Confirmando
  pagamento"), `active` (mês pago), `past_due` (última fatura recusada; o Mercado Pago tenta de novo), `cancelled`.
  `current_period_end` = próxima cobrança (o `next_payment_date` do Mercado Pago, ou um mês depois do pagamento).
- **Mensalidade.** Quem cobra é o **Mercado Pago**, todo mês na mesma data. Cada fatura aprovada
  (`subscription_authorized_payment`) vira um pagamento (`payments.source = subscription`, `provider_invoice_id`
  único) e os créditos do plano entram no saldo, **somados aos que sobraram**, pelo mesmo caminho de qualquer compra
  (pagamento travado + um lançamento `purchase` por pagamento). A vendedora recebe push + e-mail "Créditos do mês
  adicionados". O saldo não importa: a mensalidade é cobrada mesmo com créditos sobrando.
- **Recusada.** Fatura recusada: plano `past_due`, push + e-mail "Não conseguimos cobrar sua mensalidade… o Mercado
  Pago vai tentar de novo… troque o cartão" e aviso no Início/Créditos com "Trocar o cartão". A loja segue no ar com
  os créditos que tem. Aprovada numa nova tentativa, volta a `active`. Depois de seguidas recusas o Mercado Pago
  cancela a assinatura (`cancelled`, motivo `provider`).
- **Subir de plano** (Créditos → Seu plano → "Subir agora · R$ X (+N créditos)"): vale **na hora**. Cobra agora só a
  **diferença proporcional** aos dias que faltam até a próxima cobrança (`quoteUpgrade`: diferença de preço × fração
  restante do mês, mínimo R$ 1,00; mês vencido = diferença inteira), num pagamento único (`/v1/payments`,
  `payments.source = upgrade`) com o cartão **digitado de novo** no Brick (o cartão da assinatura não pode ser cobrado
  fora do ciclo). Aprovado: a **diferença de créditos entra na hora**, o plano muda e o valor da assinatura passa
  para o preço novo a partir da próxima cobrança (mesma data; `PUT /preapproval`, refeito pelo worker se falhar).
  Recusado: nada muda. Uma troca por vez; com cobrança recusada (`past_due`), primeiro trocar o cartão.
- **Descer de plano**: nada é cobrado; vale a partir da **próxima cobrança** (`next_pack_key`; o valor da assinatura
  já é trocado no Mercado Pago). "Manter este plano" desfaz.
- **Trocar o cartão**: novo cartão no Brick → `PUT /preapproval` com o token; as próximas cobranças saem nele.
- **Cancelar** (pede confirmação): cancela a assinatura no Mercado Pago, nada mais é cobrado. **A loja segue no ar**
  com os créditos que sobraram; só não entram créditos novos. Não devolve o mês pago. Encerrar ou excluir a loja
  também cancela a assinatura.
- **Assinar de novo** (cancelado ou sem plano): nova assinatura. Se o mês pago ainda não acabou, a primeira cobrança
  fica para o fim dele (`start_date`); senão, cobra na hora.
- **Webhook = fonte da verdade** (`/api/webhooks/mercadopago`): valida o `x-signature`, registra o aviso em
  `webhook_events`, **consulta o recurso na API** (nunca confia no corpo), aplica com idempotência e responde rápido.
  Tópicos: `subscription_preapproval` (assinatura), `subscription_authorized_payment` (fatura mensal) e `payment`
  (diferença do upgrade). Erro inesperado responde 500 para o Mercado Pago repetir.
- **Worker** `cron.subscriptions` a cada 30 min concilia o que o webhook não trouxe: assinaturas com cobrança vencida
  (consulta o preapproval e as faturas), valor pendente de atualizar, assinatura criada sem resposta do Mercado Pago
  (procura pela `external_reference`) e upgrade pendente (procura o pagamento; sem resposta em 2 h, cancela).
- **Sem Mercado Pago configurado (desenvolvimento)**: cartão de teste simulado; a assinatura recebe um id `sim-…` e a
  primeira fatura aprovada na hora ("Simular cartão recusado" testa a recusa).
- O aviso de saldo baixo (§6.9) continua valendo com o plano ativo (sugere subir de plano).

## 6. Área da vendedora

### 6.1 Conta

- Login com **e-mail e senha** ou **Google**.
- Cadastro pede o **WhatsApp da vendedora** (só para montar links; sem verificação).
- **Antispam da conta**: Turnstile (invisível) no cadastro e no "esqueci minha senha"; limite por IP (login e
  cadastro: 3 a cada 10 s; pedido de troca de senha: 3 por minuto); e-mail de troca de senha no máximo
  **1 a cada 2 min e 5 por dia para o mesmo endereço** (acima disso não envia, sem avisar, para não revelar a conta).
- Painel funciona completo no **celular e no computador**, desenhado primeiro para o celular.
  Instalável na tela inicial (PWA).
- **Painel na tela inicial do celular**: o ícone é a **foto de perfil da loja** (sem foto, o da Capricha) com o
  **nome da loja**, e um toque abre direto o painel (`/painel`), já logada. Manifest e ícone por loja
  (`/pwa/loja/{id}/manifest`, `/pwa/loja/{id}/icone/{180|192|512}`, PNG quadrado; `?m=1` = versão "maskable").
  - Android (Chrome): botão **"Adicionar à tela inicial"** abre a instalação num toque; sem o convite do navegador,
    passo a passo (menu ⋮ → "Adicionar à tela inicial"). iPhone: passo a passo (Compartilhar → "Adicionar à Tela
    de Início"). Navegador do Instagram/Facebook: pede para abrir no Chrome/Safari (botão copia o link do painel).
  - Fica registrado (`stores.home_screen_at`) quando ela instala pelo botão, toca em **"Já adicionei"** ou abre o
    painel pelo ícone (detectado sozinho).
  - Enquanto não houver registro, o **Início mostra o aviso "Coloque sua loja na tela inicial"** no celular, sem
    botão de fechar (some só quando ela adiciona). No computador não aparece. É também a etapa 10 do tutorial (§6.2.1).

### 6.2 Primeiro uso guiado (tutorial de ponta a ponta; pode pular etapas; barra "Sua loja está 4/8 pronta", só no Início do painel)

No topo, "Como a sua loja funciona" (aberto no primeiro acesso): materiais → produtos → capas e modelos prontos →
a cliente personaliza (só os textos) → a vendedora recebe o arquivo pronto. Cada etapa explica a regra que importa.

1. Loja: nome, link (`slug`), foto de perfil, banner, WhatsApp. Só depois do primeiro mês pago (§5.4.1). Criada a loja, começa o tutorial guiado
   obrigatório (§6.2.1), que cobre materiais, capas, produto e modelo pronto; esta lista continua como o
   passo a passo completo (com fontes, folha de teste e divulgação) no Início. **Mesma ordem e mesmas regras do
   tutorial**: as etapas 2 a 5 contam como feitas pelos mesmos dados no banco que o tutorial confere.
2. **Materiais** (§6.4.1). Aviso: produtos só podem ser montados com os materiais cadastrados (mínimo: um tamanho e
   um tipo de capa). Feita quando existem os dois.
3. **Capas e categorias**. Feita quando existe uma capa (frente) recebida: em preparo ou pronta.
4. **Primeiro produto** montado com os materiais (sem materiais, manda voltar à etapa 2).
5. **Modelos prontos**: exemplo visual "Seu nome aqui" → "Ana Clara"; aviso de que o que a cliente muda segue as
   especificações do produto (§4.2, §6.6) e que existe o "Faça você mesmo"; botão para o produto, onde fica
   "Criar novo modelo". Feita quando existe um modelo pronto ativo. **Deixar claro desde o primeiro contato** (tutorial,
   passo a passo, card de modelos): não é preciso um modelo por capa; basta subir todas as capas, porque no "Faça você
   mesmo" a cliente monta do zero com qualquer uma. Modelos prontos são atalhos/destaques.
6. **Fontes** (§6.7): a plataforma já traz as mais usadas; adicionar as próprias é opcional.
7. Folha de teste de impressão (§3.6).
8. Loja no ar: copiar link, compartilhar; resumo de como chega um pedido (crédito, WhatsApp).

### 6.2.1 Tutorial guiado obrigatório (primeiro acesso ao painel)

Logo depois de criar a loja (§6.2 etapa 1), o painel abre um tutorial no estilo **"coach marks"**: a tela escurece,
só a parte importante fica clara (um recorte, **sem seta**) e um balão curto ("Passo 3 de 10") fica ao lado dela,
sem cobri-la. A vendedora toca no
botão, faz a ação e o tutorial segue. Enquanto ele não termina, **o resto do painel fica bloqueado** (o escuro não
recebe toques); só o recorte responde.

- **Só no primeiro contato**: vale para lojas criadas a partir dele (`stores.tour`; `null` = sem tutorial, como as
  lojas antigas e as de teste). Progresso no banco, por loja: sair no meio e voltar (outro aparelho, outro dia)
  **retoma de onde parou**.
- **Cada etapa valida de verdade**: as etapas de dado só avançam quando o dado existe no banco (o navegador consulta
  `GET /api/painel/tour` ao trocar de tela e a cada 1,5 s); clicar não basta. Etapas de clique e "pular" são
  conferidas no servidor (só a etapa atual; obrigatória não pula).
- Etapas, nesta ordem:

  | #  | Etapa                     | Obrigatória | Termina quando                                         |
  | -- | ------------------------- | ----------- | ------------------------------------------------------ |
  | 1  | Boas-vindas               | sim         | toca em "Começar"                                      |
  | 2  | Foto e banner da loja     | não         | a loja tem foto (ou "Deixar para depois")              |
  | 3  | Tamanho (Meus materiais)  | sim         | existe um material `size`                              |
  | 4  | Tipo de capa              | sim         | existe um material `cover_type`                        |
  | 5  | Arame e cores             | não         | existe um material `wire` (ou "Deixar para depois")    |
  | 6  | Capas                     | sim         | existe uma capa (frente) recebida: em preparo ou pronta |
  | 7  | Primeiro produto          | sim         | existe um produto                                      |
  | 8  | Primeiro modelo pronto    | sim         | existe um modelo pronto ativo montado por ela (§6.6)   |
  | 9  | Ver a loja como a cliente | não         | toca em "Ver loja" no Início (abre aba nova) ou "Deixar para depois" |
  | 10 | Loja na tela inicial      | não         | `stores.home_screen_at` gravado (§6.1) ou "Deixar para depois"; no computador pula sozinha |
  | 11 | Tutorial encerrado        | sim         | toca em "Continuar" (grava `completedAt`)              |

- Cada etapa leva até a tela certa: se a vendedora está em outra tela, o recorte mostra o item da navegação (barra
  lateral no computador; aba inferior no celular, "Mais" para Minha loja). Formulários grandes (enviar capas, novo
  produto, criar novo modelo) ficam inteiros no recorte e o balão vai fixo no topo, com "Esconder".
- Modelo pronto: no produto, o tutorial **abre a seção "Modelos prontos"** se ela estiver minimizada e aponta
  "Criar novo modelo"; no editor do modelo, o recorte é o editor inteiro até "Criar modelo". A capa precisa estar
  pronta (processada) para aparecer na escolha; enquanto ela é preparada, o editor mostra "Sua capa está sendo
  preparada…" e atualiza sozinho (capa que falhou aponta para Capas, com o motivo).
- Diálogo aberto (ex.: "Adicionar tamanho"): o tutorial sai da frente até ele fechar.
- O balão vai abaixo, acima, à direita ou à esquerda do recorte (o primeiro lado onde cabe inteiro); se não couber
  em nenhum, fica fixo na borda da tela oposta à parte importante, com "Esconder".
- **Celular primeiro**: a 360 px o balão
  ocupa a largura menos 16 px de cada lado, a tela rola até o alvo e acompanha rolagem e teclado.
- Alvo que não aparece: na tela errada, botão "Ir para ..."; na tela certa, a dica fica solta sem bloquear (nunca
  trava a vendedora).
- **Refazer tutorial** ("Ajuda" no fim da barra lateral; no celular, em "Mais"): recomeça o tutorial do início como **passeio opcional**
  (`stores.tour.replay = true`). Nada é revalidado no banco: toda etapa avança por "Próximo", e "Sair do tutorial"
  aparece em todas as etapas (grava `completedAt`). Serve para quem já concluiu e para lojas sem tutorial; nunca
  prende o painel.
- O tutorial **nunca troca de tela sozinho** (nem no "Refazer tutorial"): quando a etapa é em outra tela, ele destaca
  o item do menu lateral (no celular, a aba) e espera a vendedora tocar; nessa fase não há "Próximo", só "Toque no
  item destacado" — é assim que ela aprende onde cada coisa fica.
- Durante o tutorial a faixa "Sua loja está N/8 pronta" some; ao concluir, ela volta com o que falta do primeiro uso
  (fontes, folha de teste, divulgar).
- Âncoras: atributos `data-tour="..."` nos botões (`nav-materiais`, `material-add-size`, `covers-upload`,
  `product-new`, `section-modelos`, `model-new`, `model-editor`, `view-store`...). Textos e alvos em
  `components/panel/tour/tour-steps.ts`; regras puras em `lib/panel/tour.ts`.

### 6.3 Slug da loja

Minúsculas, números e hífen; único; reservados bloqueados (`admin`, `app`, `api`, `www`, `login`,
`painel`, ...) e palavrões. Troca **1 vez a cada 30 dias**; slug antigo redireciona por 90 dias.

### 6.4 Produtos

- **Página do produto** (`/painel/produtos/{id}`): primeiro a seção **"Especificações do produto"** (o que a
  cliente muda nos modelos prontos, tamanhos e preços, layout padrão do texto, dados, opções); abaixo, a seção
  **"Modelos prontos"** (§6.6: mini 3D de cada um e "Criar novo modelo"). As duas **minimizam independentemente**; o aparelho lembra o estado (localStorage) e um link para algo
  dentro da seção a abre.
- **O que a cliente muda nos modelos prontos** (`products.designRules`, herdado por todos os modelos do produto):
  textos **"Muda tudo"** (padrão) ou **"Só as palavras"**; **ajustar o enquadramento da capa** (padrão: sim);
  **opções que a cliente escolhe** (cada grupo pode ficar **fixo** no padrão da vendedora, a estrela; sem
  padrão, a primeira opção). **Textos fixos** são marcados no layout padrão do texto ("A cliente pode trocar
  este texto", `TextBox.locked`). Não vale para o "Faça você mesmo".
- Produto → tamanhos (cada um com gabarito, `coverType` fixo e preço).
- Grupos de opções por produto; cada item com nome e foto opcional.
  - Grupo **arame**: itens com cor (hex) e desenho do arame (tipo, diâmetro, passo) usados no 3D.
  - Grupos **envelope canguru**, **marca-página** e **elástico**: itens com cor (hex) usada no 3D.
    Envelope pode ser **estampado** (arte da vendedora no 3D) e ter um **tema** de capa: na loja, o envelope do
    tema da capa escolhida aparece primeiro, marcado "Combina com a capa", e já vem escolhido.
  - Grupo **contracapa**: imagem / igual à capa / cor sólida.
  - Grupo **miolo**: item tem **categoria** (1 dia por página, 2 dias por página, semanal, mensal, sem datas) e
    pode ter a imagem "página aberta" do miolo para o 3D. Na loja, cada miolo é uma **miniatura** (como a
    contracapa) com o **nome** e a **categoria** embaixo; o escolhido aparece como "Floral · 1 dia por página".
    Sem imagem, a miniatura é um desenho genérico da categoria. **Não existe grupo "Calendário"**: o tipo de
    página é a categoria do miolo.
  - Demais grupos (tipo de papel...): só informativos, aparecem no detalhe do pedido no painel.
- **Materiais em produto já criado**: "Adicionar material" na página do produto lista os materiais da vendedora
  (arame, miolo, envelope, marca-página, elástico); o escolhido entra com **todas as cores** (no grupo que já
  existe, só as que faltam) e ela tira depois o que o produto não tem. Arame só soma cores ao arame do mesmo tipo
  (o tipo de arame está no gabarito). "Outro grupo" cria só contracapa ou informativo.
- Padrões pré-selecionados por grupo.
- Grupos **envelope canguru**, **marca-página** e **elástico** são sempre **opcionais** para a cliente: a loja
  mostra "Sem ..." ao lado das cores (§4.2). No pedido, a escolha "sem" fica gravada como opção
  `optionId = "none"`, nome "Sem elástico" (etc.) e sem cor; os demais grupos exigem uma opção da vendedora.

### 6.4.1 Meus materiais

- **Navegação**: "Meus materiais" é **seção própria do painel** (`/painel/materiais`; o endereço antigo
  `/painel/produtos/materiais` redireciona), logo depois de Produtos. Computador: item na barra lateral. Celular: aba
  "Materiais" na barra inferior, que tem 5 abas + **"Mais"** (Créditos e Minha loja; os créditos também ficam
  sempre no topo) para caber a 360px sem cortar texto.
- Tela **"Meus materiais"**: o que a vendedora tem, em seções separadas, cada uma com o
  seu botão "Adicionar": **Meus tamanhos**, **Meus tipos de capa**, **Meus arames**, **Meus envelopes canguru**,
  **Meus marca-páginas**, **Meus elásticos**, **Meus miolos** (`Material`, tabela `materials`).
  - Tamanho: nome + largura × altura (mm); os presets de §3.1 aparecem prontos e dá para escolher vários de uma vez.
  - Tipo de capa: capa mole (flexível), capa dura rente, capa dura com dobra (`coverType`).
  - Arame: nome + **medidas** + cores. Medidas: tipo (wire-o duplo ou espiral), diâmetro (polegadas comuns ou mm),
    passo (3:1, 2:1, 4:1; ajusta sozinho pelo tipo/diâmetro) e **área que o arame ocupa na capa** (mm, 3–40).
  - Arame, envelope, marca-página, elástico: cores (nome + hex). As **cores mais comuns** de cada material
    já aparecem para tocar; "Outra cor" inclui qualquer uma. Tudo aparece no 3D (§4.4).
  - **Miolo**: a vendedora sobe o dela — nome (os comuns aparecem para tocar), **categoria** obrigatória
    (1 dia por página, 2 dias por página, semanal, mensal, sem datas) e a **imagem do miolo** (página dupla ou
    uma página), que aparece no 3D.
  - **Envelope canguru**: **liso** (cores, como os outros) ou **estampado** — nome, **arte** (aparece no 3D) e
    o **tema** de capa com que combina (ou todos).
  - **Tudo o que a vendedora sobe aparece no 3D da cliente**: capas e contracapas, arame (desenho e cor), miolo,
    envelope (cor ou arte), marca-página e elástico. Cada envio de imagem de material ganha chave nova; o produto
    guarda a chave (apagar ou trocar a imagem do material não muda produtos já criados).
- **Novo produto é montado em cima dos materiais** quando há ao menos um tamanho e um tipo de capa: a vendedora marca
  as combinações tamanho × tipo de capa (cada uma vira um `ProductSize` com preço próprio; com mais de um tipo de capa
  o nome fica "A5 · Capa dura") e escolhe as cores/miolos que a cliente verá.
  - **Um tipo de arame por produto**: a área dele vira o `bindingZone` de todos os tamanhos (PDF); as cores
    escolhidas viram o grupo `wire`, cada item com o desenho 3D do arame.
  - Envelope, marca-página e elástico viram grupos `envelope`, `bookmark`, `elastic` (cor no 3D); envelopes
    lisos e estampados escolhidos viram **um** grupo de envelope (estampado leva a arte e o tema);
    os miolos viram um grupo "Miolo" (cada item leva a imagem e a categoria).
  **Só o que vem dos materiais vira opção**: nada de grupos "sugeridos" (miolo, cores de contracapa) que
  a vendedora não cadastrou. Sem grupo de contracapa, a contracapa é **igual à capa**. Ela pode criar grupos
  (ex.: contracapa lisa, informativo) depois, no produto. **Sem materiais não se cria produto**: a tela manda
  cadastrar pelo menos um tamanho e um tipo de capa.
- O produto guarda uma **cópia**: editar ou apagar um material não muda produtos já criados.
- **Material novo → "Em quais produtos?"**: ao terminar de cadastrar arame, envelope, marca-página, elástico ou
  miolo, abre a pergunta com **"Todos os produtos"** e cada produto já marcados; ela desmarca os que não usam o
  material ("Agora não" pula). Entra em cada produto com todas as cores, pela mesma regra de "Adicionar material".

### 6.5 Biblioteca de capas

- **Biblioteca única** por loja; capa em um ou mais **temas**; marca em quais produtos aparece (padrão: todos).
- **Painel do tema**: "Novo tema" abre um painel com o **nome e as capas** da biblioteca (toca para pôr/tirar;
  busca por nome; filtros "Sem tema" / "Escolhidas"; "Marcar todas estas"), salvos juntos. Tocar num tema da
  lista abre o mesmo painel para editar nome e capas ou apagar o tema (as capas continuam na biblioteca).
- **Enviar capas**: a tela de envio lista os temas para as capas já entrarem neles e tem **"Novo tema"** ao
  lado: cria o tema na hora (só o nome), antes de as capas subirem, e já o deixa marcado para este envio.
  Também dá para fazer pelo outro lado: selecionar capas na aba "Capas" e tocar em "Temas".
- Enquadramento automático por tamanho de produto + DPI efetivo por tamanho (pode estar ok no A5 e baixo no A4);
  ajuste manual onde precisar.
- **Destaques por produto** (ordem definida pela vendedora).
- Upload em massa (volume típico: dezenas a poucas centenas por envio):
  - **Computador**: o navegador abre o .zip (streaming), valida dimensões e DPI na hora, otimiza PNG **sem perda**,
    envia em paralelo com retomada.
  - **Celular**: envia o .zip inteiro em partes, com retomada; o servidor descompacta e processa.
    Aviso de Wi-Fi para arquivo grande em dados móveis.
  - Também aceita imagens soltas (galeria do celular).
  - PDFs dentro do .zip: rasterizados no servidor a 300 DPI.
  - Servidor gera miniaturas e versões web. Relatório final: quantas subiram, quais têm DPI baixo e para quais tamanhos.
  - **O original nunca perde qualidade**: JPEG e PNG sRGB 8 bits são guardados byte a byte; o que precisa de
    conversão (CMYK, outro perfil, rotação EXIF, 16 bits, WebP/TIFF/GIF/AVIF/HEIC) vira PNG, sem perda.
  - **Avisos de qualidade do arquivo** (`cover_arts.quality_notes`), no relatório do envio, no selo da capa e
    no detalhe dela: JPG muito comprimido (qualidade estimada < 85), GIF (256 cores), WebP com compressão e
    CMYK convertido para RGB (as cores podem mudar). Não bloqueia; sugere enviar o original em PNG.
  - Progresso visível ("640 de 1.000 enviadas"); manter a aba aberta.

### 6.6 Modelos prontos

- Só da vendedora (sem modelos da plataforma no MVP). **Capas não viram modelo sozinhas**: o modelo pronto é um
  produto que a vendedora monta (ex.: um que ela já vendeu) e deixa em destaque na loja.
- No produto do painel, seção **"Modelos prontos"** (mini 3D de cada um, "Fora da loja") e **"Criar novo modelo"**
  (`/painel/produtos/{id}/modelos/novo`): **nome**, **categoria** (um tema da loja, ou "Nova categoria" na hora),
  **capa** (da biblioteca, disponível no produto, filtrável por categoria), **arame** (cor do grupo de arame do
  produto; vem marcado para a cliente), **o que a cliente pode trocar** (todos os materiais do produto com todas
  as opções **já vêm marcados**; ela desmarca o que este modelo não tem) e **onde ficam os textos** (nome da cliente, ano, outros), no mesmo editor
  da cliente, no tamanho padrão do produto (os outros se ajustam sozinhos). Prévia "Como a cliente vê" ao lado.
  Editar, tirar/pôr na loja e apagar ficam na mesma tela. Ao salvar com categoria, a capa entra nesse tema.
- **O que a cliente pode trocar no modelo** (`designs.hidden_option_ids`): guarda só as opções **desmarcadas**
  (opção nova no produto entra liberada nos modelos). Grupo obrigatório fica com pelo menos uma; acessório
  (envelope, marca-página, elástico) pode ficar sem nenhuma (o modelo vai sem); o arame do modelo não sai. Loja,
  "Ver como a cliente" e servidor do pedido usam a mesma regra; o "Faça você mesmo" mostra tudo do produto.
- `designs`: `name`, `theme_id` (categoria) e `option_defaults` (`{ [optionGroupId]: optionId }`); a mesma capa
  pode virar mais de um modelo no produto. Modelos antigos (sem nome/categoria) usam o nome do arquivo e os temas
  da capa. Visível na loja = `active` + capa pronta e ainda disponível no produto.
- **Cada produto precisa de pelo menos um modelo pronto visível** para aparecer na página da loja e na busca;
  o painel avisa ("sem modelo, este produto não aparece na sua loja").
- **Herança**: o modelo não tem regras próprias; o que a cliente muda vem do produto (§6.4, "O que a cliente
  muda nos modelos prontos"), tanto no editor da vendedora (aba **"Ver como a cliente"**, que abre o editor da loja
  com as regras; texto fixo no produto aparece travado) quanto na loja e no servidor. **Exceção por modelo só
  restringe**: no layout próprio do modelo a vendedora pode deixar mais textos fixos; um texto fixo no produto
  continua fixo (não destrava). Grupo de opção fixo usa a escolha do modelo (`option_defaults`, ex.: o arame
  dele); sem ela, o padrão do produto. Mudar as regras do produto vale na hora para todos os modelos: rascunho
  fora das novas regras recomeça do modelo (opções fixas e enquadramento são corrigidos sozinhos); item já no
  carrinho com textos fora das regras é recusado no envio com aviso.
- O layout do modelo é o **ponto de partida**: a cliente personaliza dentro das regras, nunca a capa (§4.2). O
  painel do layout e o primeiro uso explicam a diferença para o "Faça você mesmo" (que só acrescenta subir a
  própria capa e não segue essas regras).

- **Imagem do produto na loja** (a imagem do card do produto na página inicial da loja, não a capa impressa),
  no topo do produto do painel, card "Imagem do produto na loja", com três escolhas: **Automática** (o primeiro modelo visível, na ordem dos modelos),
  **Um modelo** (a vendedora toca num dos modelos do produto, os 8 primeiros e "Ver todos"; `products.featured_design_id`, apagado o modelo
  volta a automática; fora da loja não dá para escolher, e se sair da loja depois, a loja usa o primeiro visível)
  ou **Minha foto** (foto real do produto, ex.: o caderno pronto na mesa; `products.photo_key`; ocupa a área inteira
  da imagem do card, sem moldura de capa nem arame). As escolhas se excluem: escolher modelo tira a
  foto e enviar foto tira o modelo. Foto aparece como imagem; modelo aparece com o mini 3D.

### 6.7 Fontes

- Lista padrão curada do Google Fonts (~40, com acentos e cedilha, agrupadas: manuscritas, delicadas,
  divertidas/infantis, elegantes, modernas).
- A vendedora adiciona qualquer fonte do Google Fonts pelo nome ou **sobe .ttf/.otf** (verificação de glifos
  `ãâáàçéêíóôõú` e maiúsculas; caixa de confirmação de licença). Fonte enviada é **privada da loja**.
- Tela "Fontes" (Minha loja → Fontes, e etapa 6 do primeiro uso) deixa claro que as fontes comuns já vêm prontas.

### 6.8 Pedidos

- Lista com filtros e contadores: novos, em espera (sem crédito), aprovados, em produção, entregues,
  cancelados/recusados/expirados.
- Detalhe: itens, prévias, opções, avisos de DPI, cliente com botão **"Chamar no WhatsApp"**, que abre o `wa.me`
  da cliente com **mensagem pronta**. Padrão: "Olá {cliente}, aqui é a loja {loja}, estou entrando em contato sobre o
  seu pedido #{pedido}."
  - A vendedora **personaliza o modelo** em Minha loja → "Mensagem do WhatsApp" (`stores.customerContactTemplate`,
    até 600 letras): variáveis para tocar — **{cliente}** (primeiro nome), **{loja}**, **{pedido}** (número),
    **{link}** (acompanhamento do pedido) — e prévia ao vivo. Vazio ou igual ao padrão = padrão.
  - Variável sem valor (cliente sem nome, dados apagados) sai da frase sem deixar espaço ou vírgula sobrando;
    variável desconhecida fica como foi escrita.
- Ações: aprovar, recusar, editar item, mudar status, baixar PDF (pedido ou item).
- A cada mudança de status: botão **"Avisar cliente"** abre o WhatsApp da vendedora com mensagem pronta + link.

### 6.9 Notificações à vendedora (sem WhatsApp automático)

- **Push (PWA) + e-mail** para: pedido novo, pedido em espera por falta de crédito, saldo baixo
  (≤ 5 disponíveis; sugere subir de plano), pedido perto de expirar, e no plano mensal (§5.5): mensalidade paga
  (créditos do mês adicionados) e cobrança recusada.
- **"Ative os avisos de pedido novo" no Início**: aparece em todo aparelho onde as notificações ainda não estão ativas,
  **sem botão de fechar**; some só quando ela ativa (cada aparelho pede a permissão uma vez; nenhum navegador deixa
  ativar sozinho). Bloqueadas: explica como liberar. iPhone fora do ícone: não aparece (o aviso da tela inicial vem
  antes; push no iPhone só pelo ícone). Some durante o tutorial. Na lista de pedidos o convite continua, com "Agora não".
- **Aviso no Início do painel**: sempre que chegaram pedidos desde a última vez que a vendedora viu a lista, um bloco
  destacado no topo do Início — "3 pedidos novos desde sua última visita" — lista os mais recentes (nº, cliente,
  hora; até 5, "e mais N") com link para cada um, botão "Ver todos os pedidos" e "Já vi, dispensar".
  - Entram os pedidos enviados depois de `stores.ordersSeenAt` que ainda esperam a vendedora (aguardando aprovação
    ou em espera por crédito); aprovar/recusar pelo detalhe já tira o pedido do aviso.
  - `ordersSeenAt` fica no servidor (vale em qualquer aparelho) e só avança quando ela **abre a lista de pedidos**
    ou **dispensa o aviso** — nunca só por abrir o Início — e só até o momento em que aquela tela foi montada
    (pedido que chega nesse meio-tempo continua novo).

### 6.10 Créditos e plano

Tela `/painel/creditos`, nesta ordem: aviso de cobrança recusada (se houver), saldo, **"Seu plano"** (`#plano`:
plano, situação, próxima cobrança, trocar cartão, cancelar, subir/descer de plano com o valor da diferença, assinar de
novo e o histórico de cobranças; §5.5), o que é um crédito, calculadora de horas economizadas (§8) e extrato.
A primeira assinatura acontece antes da loja, em `/painel/comecar` (§5.4.1). O Início mostra o saldo e, com o plano
ativo, "Plano X: +N créditos em DD/MM".

## 7. Retenção de dados (LGPD e custo)

| O quê                       | Regra                                                                                                                                                             |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PDF do pedido               | Gerado na aprovação; **apagado ao marcar "entregue"**; refeito sob demanda se a capa ainda existir                                                                |
| Imagem da cliente           | **Apagados ao marcar "entregue"** (aviso antes: não será possível reimprimir) e quando o pedido termina cancelado/recusado/expirado; rascunhos abandonados: 7 dias |
| Registro do pedido          | Mantido (itens, opções, textos, total, datas, miniatura ~20 KB)                                                                                                   |
| Capas e fontes da vendedora | Até ela apagar; nunca por falta de crédito                                                                                                                        |
| Nome e WhatsApp da cliente  | Enquanto a conta da vendedora existir; a vendedora pode apagar; a cliente pode pedir exclusão (ver abaixo) |
| Conta encerrada             | Loja sai do ar na hora; reabre em até 30 dias; depois tudo é apagado (ver abaixo); exportação de pedidos em planilha antes |

**Dados da cliente.** No detalhe do pedido, a vendedora apaga nome, WhatsApp (e o hash do IP) daquele pedido ou de
todos os pedidos da loja com o mesmo WhatsApp; em "Conta e dados" (`/painel/conta`) também pelo número digitado.
O registro do pedido fica (itens, opções, textos, total, datas, miniatura); a linha do tempo ganha a anotação
"Nome e WhatsApp da cliente apagados" (evento sem mudança de status, não aparece para a cliente). Se o PDF já existe,
é refeito sem os dados.

**Encerramento da conta** (`/painel/conta`, confirmação digitando ENCERRAR): `stores.closed_at` = agora; a loja
pública fica indisponível como a suspensa e recusa pedidos; o painel continua acessível (pedidos pendentes seguem
as regras normais). A vendedora pode **reabrir em até 30 dias**. A planilha (CSV UTF-8 com BOM, `;`, uma linha por
pedido) pode ser baixada a qualquer momento, inclusive nesses 30 dias. Depois de 30 dias, a tarefa diária
`cron.delete-closed-stores` apaga todos os arquivos da loja (`stores/{id}/`), a loja no banco (cascata em tudo) e a
usuária do login (se não tiver outra loja e não for admin). As **compras de créditos** são copiadas antes para
`archived_payments` (obrigação fiscal, **5 anos**; depois disso a mesma tarefa as apaga). Créditos que sobrarem
não são reembolsados.

Papéis LGPD: vendedora = controladora; plataforma = operadora. Termos de Uso e Política de Privacidade
prontos no lançamento (licenças de capas e fontes são responsabilidade da vendedora).

## 8. Landing page (site de divulgação)

Em `dominio.com.br/`. Objetivo único: fazer a vendedora começar e comprar créditos.
O texto fala da **dor da vendedora** (montar pedido no WhatsApp, refazer capa, nome errado, tempo perdido), não do
trabalho da cliente: "a cliente monta o pedido" passa a impressão de esforço e afasta a cliente final.
Seções: o que é; **a dor que resolvemos** (logo abaixo do hero); demo (3D); **planos e preços com a calculadora**
(mesma seção, com um botão "Veja como a loja funciona"); como funciona (passo a passo da loja, logo abaixo da
calculadora); dúvidas frequentes; chamada para começar. A chamada "Criar loja" fica sempre visível
(cabeçalho fixo) e leva aos planos. O plano em destaque leva o selo "Melhor escolha".
**Planos**: o preço por produto é o número principal; abaixo, "Plano mensal: R$ X/mês por N créditos a cada mês"
e o botão "Assinar X". Nada de "sem mensalidade" nem "créditos não expiram": a landing diz que é um plano
mensal no cartão, que os créditos entram todo mês, que o que sobra acumula e que dá para cancelar quando quiser.

**Calculadora**: "Quantos produtos personalizados você faz por mês?" (10–500) + "Quanto tempo você leva hoje
em cada um?" (padrão **20 min**, editável) → horas economizadas no mês, plano ideal (com o preço por mês e se cobre o
mês), custo dos produtos no mês (produtos × preço por produto do plano) e custo por hora economizada.
O botão da calculadora assina o plano ideal.

## 9. Painel administrativo (dono da plataforma)

Vendedoras (saldo, pedidos no mês, última atividade); extrato de créditos por loja; **ajuste manual com motivo
obrigatório**; pagamentos do Mercado Pago; **cupons de criadoras** e o desempenho de cada um (§5.4.2); **convites de mês grátis**
(§5.4.4); **suspender loja** (sai do ar, nada apagado); números (ativas,
produtos gerados, receita do mês). Fora do MVP: entrar como a vendedora.

**Assinaturas (acompanhar o negócio):**

- **Números**: receita mensal recorrente (soma das mensalidades em dia), assinantes em dia e ticket médio, assinaturas
  novas no mês (primeira mensalidade aprovada), cancelamentos no mês (pagantes que cancelaram pelo painel ou no
  Mercado Pago; a primeira cobrança recusada não conta) e a **taxa de cancelamento** (÷ pagantes no início do mês),
  e cobranças recusadas com o valor por mês em risco.
- **Plano de cada loja** (lista, filtro e detalhe): plano, situação (em dia, cobrança recusada, cancelada…),
  mensalidade, próxima cobrança e **uso do plano** = créditos consumidos nos últimos 30 dias ÷ créditos do plano.
  **Perto do limite** (≥ 80%): oferecer o plano maior. **Pouco uso** (≤ 20%, assinante há 14 dias ou mais): risco
  de cancelar. Lojas: filtros "Cobrança recusada", "Pouco uso", "Perto do limite" e "Canceladas".
- **Para agir** (em Números): cobrança recusada, pouco uso e perto do limite, nessa ordem, com link para a loja.
- **Avisos ao dono por e-mail** (worker `cron.owner-alerts`, a cada 10 min, para `ADMIN_EMAILS`): assinatura nova,
  cobrança recusada e cancelamento, cada um uma vez só (`owner_alerts`), olhando os últimos 3 dias. Renovação não
  avisa (o Mercado Pago já avisa cada pagamento recebido).
- **Aviso de erro por e-mail**: todo erro do servidor (página, rota de API ou ação do site, via `onRequestError`;
  falha de tarefa do worker, a cada tentativa) vai para `error_events`. O worker `cron.error-digest`, a cada 10 min,
  manda **um** resumo para `ADMIN_EMAILS` (agrupado por onde aconteceu e mensagem, com quantas vezes) e marca como
  avisado; registros com mais de 30 dias são apagados. Sem `ADMIN_EMAILS`, não manda nada.

## 10. Plataforma

- TypeScript em tudo. Next.js (App Router) + Node. PostgreSQL. Detalhes de bibliotecas: `docs/pesquisa-tecnica.md`.
- Um VPS (~R$ 30–40/mês) com Docker; arquivos no Cloudflare R2; Cloudflare na frente (CDN/SSL); backup diário
  do banco no R2.
- **Isolamento por loja**: toda linha de dados de loja tem `store_id`; PostgreSQL Row-Level Security; arquivos em
  prefixos por loja; originais só acessados pelo servidor.
- Trabalho pesado (imagens, PDF, .zip) em worker separado com fila no Postgres.
- **Saúde**: `GET /api/saude` responde 200 com site, banco e worker no ar (o worker conta como vivo se o
  `cron.subscriptions` concluiu nos últimos 75 min) e 503 caso contrário; um monitor externo gratuito avisa por e-mail.
- Cabeçalhos de segurança em todas as páginas: o site não abre dentro de iframe de outro (`frame-ancestors 'none'`),
  `nosniff`, `Referrer-Policy`, sem câmera/microfone/localização e HSTS em produção.
- O deploy (`migrate`) aplica as migrações e instala as fontes da plataforma; `NEXT_PUBLIC_*` vão como argumentos
  do build (`docs/deploy.md`).

## 11. Pendências do dono

1. ~~Créditos de cortesia no cadastro~~: decidido, não há; a loja exige o primeiro mês pago (§5.4.1).
2. ~~Domínio da plataforma~~: decidido, **`lojacapricha.com.br`** (as lojas ficam em `lojacapricha.com.br/{slug}`). A marca continua só **Capricha** (`NEXT_PUBLIC_BRAND_NAME`; identidade em `DESIGN.md`). `capricha.com.br` está ocupado (vencido, em congelamento desde 11/2026); tentar no processo de liberação do Registro.br (previsto para fev./mar. de 2027) e, se vier, redirecionar para o principal.
3. Validar presets de tamanho (A6, colegial, universitário, A4) com fornecedores.
4. Texto final dos Termos de Uso e da Política de Privacidade.

## 12. Fora do MVP

WhatsApp automático (API da Meta) · marketplace/vitrine de lojas · subdomínio e domínio próprio · frete e cupom de desconto na loja da vendedora ·
imprimir vários pedidos juntos (próximo passo) · modelos da plataforma · folhear as páginas do miolo no 3D · imagem solta
(não fundo) da cliente · texto na contracapa · geração do miolo · classificação automática por IA ·
admin entrar como vendedora · temas visuais por loja.
