import { CREDIT_PACKS, MAX_HELD_ITEMS_PER_STORE } from "@capaki/domain";
import type { Metadata } from "next";
import Link from "next/link";
import {
  LegalDocument,
  type LegalSection,
  LEGAL_OPERATOR as OP,
} from "@/components/marketing/legal-document";
import { socialMetadata } from "@/components/marketing/site";
import { BRAND_NAME as B } from "@/lib/brand";

const DESCRIPTION = `Regras de uso da ${B} para vendedoras de papelaria personalizada: loja, créditos, conteúdo, pagamentos e responsabilidades.`;

export const metadata: Metadata = {
  title: "Termos de Uso",
  description: DESCRIPTION,
  ...socialMetadata(`Termos de Uso · ${B}`, DESCRIPTION, "/termos"),
};

const minPack = Math.min(...CREDIT_PACKS.map((p) => p.credits));

const sections: LegalSection[] = [
  {
    id: "quem-somos",
    title: "Quem somos e aceitação",
    body: (
      <>
        <p>
          A {B} (“Plataforma”) é um serviço on-line operado por {OP.name},
          pessoa física inscrita no CPF sob o nº {OP.cpf}, com contato pelo
          e-mail {OP.email} (“nós”).
        </p>
        <p>
          Estes Termos de Uso regulam o uso da Plataforma pelas pessoas que
          criam uma loja para vender produtos de papelaria personalizada
          (“Vendedora”) e, no que couber, pelas pessoas que acessam essas lojas
          para montar pedidos (“Cliente”). Ao criar uma conta ou usar a
          Plataforma, você declara que leu, entendeu e concorda com estes Termos
          e com a{" "}
          <Link href="/privacidade" className="underline underline-offset-4">
            Política de Privacidade
          </Link>
          . Se não concordar, não use a Plataforma.
        </p>
      </>
    ),
  },
  {
    id: "definicoes",
    title: "Definições",
    body: (
      <ul>
        <li>
          <strong>Loja:</strong> a página pública da Vendedora, acessada pelo
          endereço próprio dela na Plataforma.
        </li>
        <li>
          <strong>Produto personalizado:</strong> uma configuração única de
          produto (capa ou fundo, textos e todas as opções escolhidas).
        </li>
        <li>
          <strong>Crédito:</strong> unidade pré-paga que a Vendedora compra da
          Plataforma. 1 crédito = 1 produto personalizado, independentemente da
          quantidade de cópias daquele produto no pedido.
        </li>
        <li>
          <strong>Pedido:</strong> o conjunto de produtos personalizados enviado
          por uma Cliente a uma Loja.
        </li>
        <li>
          <strong>Conteúdo da Vendedora:</strong> capas, imagens, fontes,
          textos, logotipo, foto de perfil, banner e demais arquivos enviados
          pela Vendedora.
        </li>
        <li>
          <strong>Conteúdo da Cliente:</strong> textos digitados e imagens
          enviadas pela Cliente ao montar um pedido.
        </li>
      </ul>
    ),
  },
  {
    id: "o-que-fazemos",
    title: "O que a Plataforma faz (e o que não faz)",
    body: (
      <>
        <p>
          A Plataforma é uma ferramenta de software. Ela permite que a Vendedora
          publique uma loja com suas capas, que a Cliente personalize produtos e
          envie pedidos, e que a Vendedora receba arquivos PDF prontos para
          impressão.
        </p>
        <p>
          A Plataforma <strong>não</strong>:
        </p>
        <ul>
          <li>
            vende, produz, imprime ou entrega produtos — quem vende é sempre a
            Vendedora;
          </li>
          <li>
            recebe, intermedeia ou repassa pagamentos entre Cliente e Vendedora.
            O pagamento e a entrega são combinados diretamente entre elas, fora
            da Plataforma;
          </li>
          <li>
            é um marketplace: não existe vitrine pública de lojas, e as capas de
            uma Vendedora não são exibidas para outras Vendedoras;
          </li>
          <li>
            verifica previamente a titularidade ou a licença do Conteúdo da
            Vendedora ou da Cliente.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "conta",
    title: "Cadastro e conta",
    body: (
      <>
        <p>
          Para criar uma loja, você precisa ter 18 anos ou mais (ou ser
          legalmente emancipada) e fornecer dados verdadeiros: nome, e-mail e
          número de WhatsApp. Não exigimos CNPJ.
        </p>
        <ul>
          <li>
            Cada conta tem uma única loja. A conta é pessoal; não compartilhe
            sua senha.
          </li>
          <li>
            Você é responsável por tudo o que for feito com a sua conta. Avise
            imediatamente pelo e-mail {OP.email} se suspeitar de uso indevido.
          </li>
          <li>
            Podemos recusar ou cancelar cadastros com dados falsos ou que violem
            estes Termos.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "loja",
    title: "Loja e endereço",
    body: (
      <>
        <p>
          O endereço da loja usa letras minúsculas, números e hífen. Endereços
          reservados pela Plataforma, ofensivos ou que usem marca de terceiros
          sem autorização podem ser recusados ou alterados.
        </p>
        <p>
          A Vendedora pode trocar o endereço uma vez a cada 30 dias. O endereço
          antigo redireciona para o novo por 90 dias e depois pode ser usado por
          outra pessoa.
        </p>
      </>
    ),
  },
  {
    id: "creditos",
    title: "Plano mensal, créditos e pagamento",
    body: (
      <>
        <h3>Como os créditos funcionam</h3>
        <ul>
          <li>
            O serviço é contratado por <strong>plano mensal</strong>: a cada
            mês, a Vendedora recebe os créditos do plano escolhido (a partir de{" "}
            {minPack} créditos por mês), pelo preço exibido na Plataforma no
            momento da assinatura. A loja é criada depois do pagamento do
            primeiro mês.
          </li>
          <li>
            A mensalidade é uma assinatura no Mercado Pago, cobrada
            automaticamente no cartão de crédito cadastrado, todo mês na mesma
            data. A Vendedora pode cancelar o plano a qualquer momento, sem
            multa nem fidelidade; o cancelamento impede as cobranças seguintes e
            não devolve mensalidades já pagas. Se a cobrança for recusada, o
            Mercado Pago tenta de novo nos dias seguintes e a Vendedora pode
            trocar o cartão no painel; depois de seguidas recusas, a assinatura
            é cancelada.
          </li>
          <li>
            A troca para um plano de maior valor vale na hora: é cobrada a
            diferença de preço proporcional aos dias que faltam até a próxima
            mensalidade, a diferença de créditos entra imediatamente e o novo
            valor vale a partir da mensalidade seguinte, na mesma data. A troca
            para um plano de menor valor vale a partir da mensalidade seguinte.
          </li>
          <li>
            Quando a Cliente envia um pedido, os créditos necessários ficam
            reservados. O crédito só é consumido quando a Vendedora aprova o
            pedido. Se o pedido for recusado, cancelado ou expirar, a reserva é
            liberada.
          </li>
          <li>
            Sem saldo disponível, os pedidos novos ficam em espera (até{" "}
            {MAX_HELD_ITEMS_PER_STORE} itens por loja) e são liberados por ordem
            de chegada quando entrarem novos créditos. Nenhum conteúdo é apagado
            por falta de crédito, e a loja continua no ar mesmo sem plano ativo.
          </li>
          <li>
            Correções feitas pela Vendedora em itens de um pedido não consomem
            créditos adicionais.
          </li>
          <li>
            <strong>Créditos que sobram no mês continuam no saldo</strong>{" "}
            enquanto a conta existir, mesmo depois de cancelar o plano. Créditos
            são pessoais da loja e não podem ser transferidos, vendidos ou
            convertidos em dinheiro.
          </li>
        </ul>
        <h3>Pagamento</h3>
        <p>
          O plano mensal e a diferença ao subir de plano são pagos com cartão de
          crédito, sempre por meio do Mercado Pago. Não recebemos nem
          armazenamos dados de cartão: guardamos só a bandeira e os 4 últimos
          dígitos para exibição. Os créditos são liberados automaticamente após
          a confirmação do pagamento pelo Mercado Pago. Podemos alterar os
          preços dos planos com aviso prévio de 30 dias por e-mail; a alteração
          vale a partir da mensalidade seguinte ao aviso e não afeta créditos já
          recebidos.
        </p>
        <h3>Arrependimento e reembolso</h3>
        <p>
          Como a contratação é feita pela internet, a Vendedora pode desistir da
          assinatura (primeira mensalidade) ou de uma troca para plano maior em
          até <strong>7 (sete) dias</strong> contados da confirmação do
          pagamento, nos termos do art. 49 do Código de Defesa do Consumidor,
          desde que os créditos daquele pagamento{" "}
          <strong>não tenham sido utilizados</strong>. O pedido deve ser feito
          pelo e-mail {OP.email}; o valor é devolvido pelo mesmo meio de
          pagamento. Fora dessa hipótese, créditos comprados não são
          reembolsáveis, salvo quando a lei determinar ou quando houver falha da
          Plataforma que impeça o uso do serviço. Mensalidades seguintes não são
          reembolsáveis depois de cobradas; para não pagar o próximo mês, basta
          cancelar o plano antes do vencimento.
        </p>
        <p>
          Contestações de pagamento (chargeback) consideradas indevidas, ou
          pagamentos estornados, levam à remoção dos créditos correspondentes e
          podem levar à suspensão da loja.
        </p>
      </>
    ),
  },
  {
    id: "vendedora-cliente",
    title: "Relação entre Vendedora e Cliente",
    body: (
      <>
        <p>
          A Vendedora é a única fornecedora dos produtos vendidos na sua loja e
          é a única responsável perante a Cliente, inclusive pelas obrigações do
          Código de Defesa do Consumidor: preço, informações dos produtos,
          cobrança, produção, prazos, entrega, trocas, devoluções e emissão de
          documentos fiscais, quando exigidos.
        </p>
        <p>
          Na finalização do pedido, a Plataforma avisa a Cliente que “o
          pagamento e a entrega são combinados diretamente com a vendedora”. A
          Plataforma não é parte da venda e não responde por desacordos entre
          Vendedora e Cliente, mas pode colaborar com informações técnicas do
          pedido quando solicitado.
        </p>
      </>
    ),
  },
  {
    id: "conteudo-vendedora",
    title: "Conteúdo da Vendedora e licenças",
    body: (
      <>
        <p>
          Ao enviar capas, imagens, fontes ou qualquer outro arquivo, a
          Vendedora declara e garante que é titular dos direitos ou possui
          licença válida que permita o uso comercial, a reprodução e a impressão
          daquele conteúdo em produtos vendidos a terceiros. Isso inclui:
        </p>
        <ul>
          <li>
            artes compradas de terceiros (verifique se a licença permite revenda
            em produtos personalizados);
          </li>
          <li>
            personagens, marcas, logotipos e ilustrações protegidos — o uso sem
            licença do titular é de responsabilidade exclusiva da Vendedora;
          </li>
          <li>
            fontes enviadas em arquivo (.ttf/.otf), cuja licença deve permitir
            uso comercial e incorporação em arquivos de impressão. Ao enviar uma
            fonte, a Vendedora confirma essa licença na própria Plataforma.
          </li>
        </ul>
        <p>
          A Vendedora concede à Plataforma uma licença limitada, não exclusiva,
          gratuita e revogável para armazenar, processar, redimensionar, gerar
          miniaturas, exibir na loja dela e compor os arquivos de impressão,
          exclusivamente para prestar o serviço. O Conteúdo da Vendedora é
          privado da loja dela e não é usado em outras lojas nem para divulgação
          da Plataforma sem autorização.
        </p>
        <p>
          A Vendedora responde por reclamações de terceiros relacionadas ao
          conteúdo que enviou e se compromete a ressarcir a Plataforma por
          prejuízos decorrentes dessas reclamações.
        </p>
        <h3>Notificação de violação</h3>
        <p>
          Quem acreditar que um conteúdo publicado em uma loja viola seus
          direitos pode escrever para {OP.email} com a identificação do
          conteúdo, o endereço da loja e a comprovação da titularidade. Podemos
          remover ou bloquear o conteúdo e avisaremos a Vendedora.
        </p>
      </>
    ),
  },
  {
    id: "conteudo-cliente",
    title: "Conteúdo da Cliente",
    body: (
      <>
        <p>
          Ao enviar uma imagem própria para usar como fundo de capa, a Cliente
          confirma, por meio de caixa de seleção obrigatória, que tem o direito
          de usar aquela imagem — inclusive o direito de imagem das pessoas que
          aparecem nela — e autoriza a sua reprodução no produto encomendado.
        </p>
        <p>
          A Vendedora pode recusar pedidos com conteúdo que considere inadequado
          ou que aparente violar direitos de terceiros. A Plataforma não revisa
          previamente o Conteúdo da Cliente.
        </p>
      </>
    ),
  },
  {
    id: "usos-proibidos",
    title: "Usos proibidos",
    body: (
      <>
        <p>É proibido usar a Plataforma para:</p>
        <ul>
          <li>
            publicar ou imprimir conteúdo ilegal, pornográfico, violento, de
            ódio, discriminatório ou que explore crianças e adolescentes;
          </li>
          <li>violar direitos autorais, de marca ou de imagem de terceiros;</li>
          <li>enganar clientes ou praticar fraude;</li>
          <li>
            enviar arquivos maliciosos, tentar acessar dados de outras lojas,
            sobrecarregar, copiar em massa (scraping) ou contornar limites e
            mecanismos de segurança da Plataforma;
          </li>
          <li>revender ou sublicenciar o acesso à Plataforma.</li>
        </ul>
      </>
    ),
  },
  {
    id: "impressao",
    title: "Arquivos de impressão",
    body: (
      <>
        <p>
          Os PDFs são gerados conforme as medidas (gabarito) configuradas pela
          Vendedora para cada tamanho de produto, incluindo sangria, margem de
          segurança e área do arame. Antes de vender, a Vendedora deve imprimir
          a folha de teste e conferir as medidas com a sua impressora, papel e
          acabamento.
        </p>
        <p>
          A Plataforma avisa quando a resolução de uma imagem é baixa para o
          tamanho escolhido, mas não garante fidelidade de cores, que depende de
          tela, impressora, tinta, papel e calibração. Cabe à Vendedora conferir
          cada arquivo antes de imprimir. Itens podem ser corrigidos
          gratuitamente a qualquer momento.
        </p>
      </>
    ),
  },
  {
    id: "retencao",
    title: "Guarda de arquivos",
    body: (
      <>
        <p>
          Para proteger dados pessoais e reduzir custos, o PDF do pedido e as
          imagens enviadas pela Cliente são apagados quando a Vendedora marca o
          pedido como entregue (com aviso prévio de que não será possível
          reimprimir) ou quando o pedido termina cancelado, recusado ou
          expirado. O registro do pedido (itens, opções, textos, valores, datas
          e uma miniatura) é mantido. Os detalhes estão na{" "}
          <Link href="/privacidade" className="underline underline-offset-4">
            Política de Privacidade
          </Link>
          .
        </p>
        <p>
          A Vendedora deve manter cópia própria dos arquivos que considerar
          importantes. A Plataforma faz cópias de segurança do banco de dados,
          mas não garante a recuperação de arquivos apagados conforme estas
          regras.
        </p>
      </>
    ),
  },
  {
    id: "dados",
    title: "Proteção de dados pessoais",
    body: (
      <>
        <p>
          Em relação aos dados pessoais das Clientes de uma loja (nome,
          WhatsApp, textos e imagens dos pedidos), a{" "}
          <strong>Vendedora é a controladora</strong> e a{" "}
          <strong>Plataforma é a operadora</strong>, nos termos da Lei nº
          13.709/2018 (LGPD). Isso significa que:
        </p>
        <ul>
          <li>
            a Plataforma trata esses dados somente para prestar o serviço à
            Vendedora, conforme estes Termos e as configurações feitas por ela,
            e não os usa para finalidades próprias;
          </li>
          <li>
            a Vendedora é responsável por ter base legal para o tratamento,
            informar suas Clientes e atender aos pedidos delas (acesso,
            correção, exclusão), podendo usar as ferramentas da Plataforma para
            isso — por exemplo, apagar o nome e o WhatsApp de uma Cliente de um
            pedido ou de todos os pedidos daquele número;
          </li>
          <li>
            a Plataforma adota medidas de segurança, comunica à Vendedora
            incidentes que envolvam dados das Clientes dela e pode contratar
            suboperadores (hospedagem, armazenamento, e-mail) com obrigações
            equivalentes;
          </li>
          <li>
            a Vendedora só deve usar os dados das Clientes para atender os
            pedidos e se relacionar com elas de forma lícita.
          </li>
        </ul>
        <p>
          Em relação aos dados da própria Vendedora, a Plataforma é a
          controladora, conforme a Política de Privacidade.
        </p>
      </>
    ),
  },
  {
    id: "disponibilidade",
    title: "Disponibilidade e suporte",
    body: (
      <p>
        Trabalhamos para manter a Plataforma disponível, mas ela pode ficar fora
        do ar por manutenção, falhas de fornecedores ou motivos fora do nosso
        controle. Não há garantia de disponibilidade ininterrupta. O suporte é
        prestado pelo e-mail {OP.email}, em dias úteis.
      </p>
    ),
  },
  {
    id: "suspensao",
    title: "Suspensão e encerramento",
    body: (
      <>
        <p>
          Podemos suspender uma loja em caso de violação destes Termos, suspeita
          de fraude, contestação de pagamento indevida ou ordem de autoridade. A
          loja suspensa sai do ar, mas nada é apagado durante a suspensão.
          Informaremos o motivo pelo e-mail cadastrado, salvo quando a lei
          impedir.
        </p>
        <p>
          A Vendedora pode encerrar a conta a qualquer momento pelo painel, com
          confirmação. A loja sai do ar na hora e a Vendedora pode reabrir a
          conta em até 30 dias. Passado esse prazo, todos os dados da loja
          (pedidos, capas, fontes, dados das Clientes e o acesso da Vendedora)
          são apagados, exceto os registros de compra de créditos, que guardamos
          pelo prazo exigido pela legislação fiscal. Antes do encerramento, e
          também durante esses 30 dias, ela pode exportar os pedidos em
          planilha. Créditos não utilizados não são reembolsados no
          encerramento, ressalvado o direito de arrependimento descrito na seção
          de créditos.
        </p>
      </>
    ),
  },
  {
    id: "responsabilidade",
    title: "Limitação de responsabilidade",
    body: (
      <p>
        Na máxima extensão permitida pela lei, a Plataforma não responde por
        lucros cessantes, perda de vendas, erros de impressão decorrentes de
        configurações da Vendedora, conteúdo enviado por Vendedoras ou Clientes,
        nem por negociações entre elas. Quando houver responsabilidade, ela fica
        limitada ao valor pago pela Vendedora à Plataforma nos 12 meses
        anteriores ao fato. Nada nestes Termos afasta direitos que a lei garante
        ao consumidor.
      </p>
    ),
  },
  {
    id: "propriedade",
    title: "Propriedade intelectual da Plataforma",
    body: (
      <p>
        O software, a marca {B}, o layout e os textos da Plataforma pertencem ao
        seu operador. Estes Termos não transferem nenhum desses direitos;
        concedem apenas o uso do serviço enquanto a conta estiver ativa.
      </p>
    ),
  },
  {
    id: "alteracoes",
    title: "Alterações destes Termos",
    body: (
      <p>
        Podemos atualizar estes Termos. Mudanças relevantes serão avisadas por
        e-mail ou no painel com pelo menos 15 dias de antecedência. Se você
        continuar usando a Plataforma depois da data de vigência, estará de
        acordo com a nova versão.
      </p>
    ),
  },
  {
    id: "lei-foro",
    title: "Lei aplicável e foro",
    body: (
      <p>
        Estes Termos são regidos pelas leis do Brasil. Fica eleito o foro do
        domicílio da Vendedora quando ela for consumidora; nos demais casos, o
        foro da comarca de {OP.city}.
      </p>
    ),
  },
  {
    id: "contato",
    title: "Contato",
    body: (
      <p>
        Dúvidas sobre estes Termos: {OP.email}. Responsável: {OP.name}, CPF{" "}
        {OP.cpf}, {OP.city}.
      </p>
    ),
  },
];

export default function TermsPage() {
  return (
    <LegalDocument
      title="Termos de Uso"
      intro={
        <p>
          As regras para usar a {B}: o que fazemos, o que fica com você, como
          funcionam os créditos e quem responde por quê. Escrevemos em linguagem
          simples; se algo não ficar claro, fale com a gente.
        </p>
      }
      sections={sections}
      related={{ href: "/privacidade", label: "Política de Privacidade" }}
    />
  );
}
