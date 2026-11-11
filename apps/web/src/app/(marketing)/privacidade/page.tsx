import type { Metadata } from "next";
import Link from "next/link";
import {
  LegalDocument,
  type LegalSection,
  LEGAL_OPERATOR as OP,
} from "@/components/marketing/legal-document";
import { socialMetadata } from "@/components/marketing/site";
import { BRAND_NAME as B } from "@/lib/brand";

const DESCRIPTION = `Como a ${B} trata dados pessoais de vendedoras e de clientes das lojas, conforme a LGPD.`;

export const metadata: Metadata = {
  title: "Política de Privacidade",
  description: DESCRIPTION,
  ...socialMetadata(
    `Política de Privacidade · ${B}`,
    DESCRIPTION,
    "/privacidade",
  ),
};

const RETENTION: Array<[string, string]> = [
  [
    "PDF do pedido",
    "Gerado na aprovação e apagado quando a Vendedora marca o pedido como entregue. Pode ser refeito sob demanda enquanto a capa da Vendedora existir.",
  ],
  [
    "Imagem enviada pela Cliente",
    "Apagada quando o pedido é marcado como entregue (com aviso prévio à Vendedora) ou termina cancelado, recusado ou expirado. Rascunhos abandonados: 7 dias.",
  ],
  [
    "Registro do pedido",
    "Mantido enquanto a conta da Vendedora existir: itens, opções, textos, total, datas e uma miniatura leve da capa.",
  ],
  [
    "Nome e WhatsApp da Cliente",
    "Enquanto a conta da Vendedora existir. A Vendedora pode apagar a qualquer momento pelo painel (de um pedido ou de todos os pedidos de um número) e a Cliente pode pedir a exclusão. O pedido continua no histórico, sem esses dados.",
  ],
  [
    "Capas e fontes da Vendedora",
    "Até a Vendedora apagar. Nunca são apagadas por falta de crédito.",
  ],
  [
    "Conta encerrada",
    "A loja sai do ar na hora e a Vendedora pode reabrir a conta em até 30 dias. Depois disso, todos os dados da loja (arquivos, pedidos, dados das Clientes) e o cadastro da Vendedora são apagados; ficam só os registros de compra de créditos, pelo prazo fiscal. Até lá, a Vendedora pode exportar os pedidos em planilha.",
  ],
  [
    "Registros de compra de créditos",
    "Pelo prazo exigido pela legislação fiscal e para defesa em processos (em regra, 5 anos).",
  ],
  [
    "Contato deixado antes do cadastro (e-mail e WhatsApp)",
    "Até 12 meses sem nova interação, ou até você pedir para sair (o que vier primeiro).",
  ],
  [
    "Registros de acesso (IP, data e hora)",
    "Quando a lei exigir (Marco Civil da Internet, Lei nº 12.965/2014, art. 15), por 6 meses. O IP de quem envia um pedido é guardado só de forma irreversível (hash), para prevenir spam.",
  ],
  [
    "Cópias de segurança",
    "Substituídas diariamente; dados apagados deixam de existir nas cópias em até 30 dias.",
  ],
];

const sections: LegalSection[] = [
  {
    id: "quem-somos",
    title: "Quem somos e papéis na LGPD",
    body: (
      <>
        <p>
          A {B} é operada por {OP.name}, CPF {OP.cpf}, {OP.city} (“nós”). Esta
          Política explica como tratamos dados pessoais, de acordo com a Lei
          Geral de Proteção de Dados (Lei nº 13.709/2018 — “LGPD”).
        </p>
        <p>Temos dois papéis diferentes:</p>
        <ul>
          <li>
            <strong>Controladora</strong> dos dados das{" "}
            <strong>Vendedoras</strong> (quem cria uma loja) e dos visitantes
            deste site: nós decidimos como e por que esses dados são tratados.
          </li>
          <li>
            <strong>Operadora</strong> dos dados das <strong>Clientes</strong>{" "}
            das lojas (quem monta um pedido): tratamos esses dados em nome da
            Vendedora, que é a controladora, apenas para que a loja dela
            funcione. Cada Vendedora responde pelo uso que faz dos dados das
            suas Clientes.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "dados",
    title: "Quais dados tratamos",
    body: (
      <>
        <h3>Da Vendedora</h3>
        <ul>
          <li>
            Cadastro: nome, e-mail, senha (guardada de forma irreversível, com
            hash) ou dados básicos da conta Google (nome, e-mail e foto), e
            número de WhatsApp.
          </li>
          <li>
            Antes do cadastro, ao escolher um plano: e-mail e WhatsApp, para
            ajudar a terminar a criação da loja e enviar novidades e ofertas da
            plataforma. Dá para pedir para sair a qualquer momento.
          </li>
          <li>
            Loja: nome, endereço, foto de perfil, banner, produtos, preços,
            capas, fontes e configurações.
          </li>
          <li>
            Plano e compras de créditos: plano, valor, data e status de cada
            pagamento, e a bandeira e os 4 últimos dígitos do cartão do plano.
            Os dados de cartão são tratados apenas pelo Mercado Pago; nós não os
            recebemos.
          </li>
          <li>
            Notificações: e-mail e, se você permitir, a inscrição de
            notificações do navegador (push).
          </li>
          <li>
            Dados técnicos: endereço IP, data e hora de acesso, navegador e
            dispositivo.
          </li>
        </ul>
        <h3>Da Cliente (em nome da Vendedora)</h3>
        <ul>
          <li>Nome e número de WhatsApp informados ao finalizar o pedido.</li>
          <li>
            Conteúdo do pedido: produto, opções, textos digitados (que podem
            incluir nomes de terceiros, como o nome de uma criança na capa) e a
            imagem enviada como fundo, quando houver.
          </li>
          <li>
            Proteção contra abuso: um código derivado do IP (hash, sem guardar o
            IP em claro) para limitar pedidos pendentes, e a verificação
            anti-robô do Cloudflare Turnstile.
          </li>
          <li>
            Rascunho do pedido salvo no próprio navegador da Cliente, para ela
            não perder o que montou.
          </li>
        </ul>
        <p>
          A Cliente não cria conta e não informa CPF, endereço ou dados de
          pagamento na Plataforma: o pagamento é combinado direto com a
          Vendedora.
        </p>
      </>
    ),
  },
  {
    id: "finalidades",
    title: "Para que usamos e com qual base legal",
    body: (
      <table>
        <thead>
          <tr>
            <th scope="col">Finalidade</th>
            <th scope="col">Base legal (LGPD, art. 7º)</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              Criar e manter a conta e a loja, gerar os arquivos de impressão,
              vender e liberar créditos, enviar avisos de pedidos e de saldo
            </td>
            <td>Execução de contrato (inciso V)</td>
          </tr>
          <tr>
            <td>
              Guardar registros de acesso e de pagamentos, atender ordens de
              autoridades
            </td>
            <td>Cumprimento de obrigação legal (inciso II)</td>
          </tr>
          <tr>
            <td>
              Segurança, prevenção de fraude e spam, isolamento entre lojas,
              melhoria do serviço com dados agregados
            </td>
            <td>Legítimo interesse (inciso IX)</td>
          </tr>
          <tr>
            <td>Notificações push no navegador</td>
            <td>Consentimento (inciso I), revogável a qualquer momento</td>
          </tr>
          <tr>
            <td>Defesa em processos judiciais ou administrativos</td>
            <td>Exercício regular de direitos (inciso VI)</td>
          </tr>
          <tr>
            <td>Dados das Clientes</td>
            <td>
              Definida pela Vendedora (controladora); em regra, execução de
              contrato entre Vendedora e Cliente
            </td>
          </tr>
        </tbody>
      </table>
    ),
  },
  {
    id: "criancas",
    title: "Dados de crianças e adolescentes",
    body: (
      <p>
        A Plataforma é destinada a adultos. Produtos infantis podem conter o
        nome ou a foto de uma criança, informados pela Cliente adulta
        responsável. Esses dados são usados apenas para produzir o item
        encomendado, no melhor interesse da criança (LGPD, art. 14), e seguem as
        mesmas regras de exclusão das demais imagens e textos de pedidos.
      </p>
    ),
  },
  {
    id: "compartilhamento",
    title: "Com quem compartilhamos",
    body: (
      <>
        <p>
          Não vendemos dados pessoais. Compartilhamos apenas o necessário com
          fornecedores que nos ajudam a prestar o serviço (suboperadores):
        </p>
        <ul>
          <li>
            <strong>Hospedagem do servidor</strong> ([NOME DO PROVEDOR]):
            processamento e banco de dados.
          </li>
          <li>
            <strong>Cloudflare</strong>: rede de entrega, proteção,
            armazenamento de arquivos (R2) e verificação anti-robô (Turnstile).
          </li>
          <li>
            <strong>Mercado Pago</strong>: processamento dos pagamentos de
            créditos das Vendedoras.
          </li>
          <li>
            <strong>Google</strong>: login com Google (quando escolhido) e
            fontes tipográficas.
          </li>
          <li>
            <strong>Provedor de e-mail transacional</strong> ([NOME DO
            PROVEDOR]): envio de avisos.
          </li>
          <li>
            <strong>Serviços de push dos navegadores</strong> (Google, Apple,
            Mozilla): entrega de notificações, quando autorizadas.
          </li>
        </ul>
        <p>
          A Vendedora vê os dados das Clientes que fizeram pedidos na loja dela.
          Nenhuma Vendedora vê dados de outra loja. Também podemos fornecer
          dados a autoridades quando a lei exigir.
        </p>
      </>
    ),
  },
  {
    id: "internacional",
    title: "Transferência internacional",
    body: (
      <p>
        Alguns fornecedores (como Cloudflare e Google) podem processar dados
        fora do Brasil. Nesses casos, a transferência segue o art. 33 da LGPD,
        com fornecedores que adotam garantias contratuais e técnicas de proteção
        compatíveis com a lei brasileira.
      </p>
    ),
  },
  {
    id: "retencao",
    title: "Por quanto tempo guardamos",
    body: (
      <>
        <p>
          Guardamos os dados só pelo tempo necessário. Os arquivos mais pesados
          e sensíveis (PDFs e imagens das Clientes) são apagados assim que o
          pedido termina:
        </p>
        <table>
          <thead>
            <tr>
              <th scope="col">Dado</th>
              <th scope="col">Regra</th>
            </tr>
          </thead>
          <tbody>
            {RETENTION.map(([what, rule]) => (
              <tr key={what}>
                <td className="font-medium">{what}</td>
                <td>{rule}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </>
    ),
  },
  {
    id: "seguranca",
    title: "Segurança",
    body: (
      <>
        <ul>
          <li>Conexões criptografadas (HTTPS) em todo o site.</li>
          <li>
            Isolamento entre lojas no banco de dados: cada consulta só enxerga
            os dados da loja em questão.
          </li>
          <li>
            Arquivos originais ficam em armazenamento privado e só são acessados
            pelo servidor; o navegador recebe versões otimizadas ou links
            temporários.
          </li>
          <li>Senhas com hash; acesso administrativo restrito.</li>
          <li>Cópias de segurança diárias do banco de dados.</li>
        </ul>
        <p>
          Nenhum sistema é totalmente imune a falhas. Se ocorrer um incidente de
          segurança que possa causar risco ou dano relevante, avisaremos as
          pessoas afetadas, as Vendedoras envolvidas e a Autoridade Nacional de
          Proteção de Dados (ANPD), conforme o art. 48 da LGPD.
        </p>
      </>
    ),
  },
  {
    id: "direitos",
    title: "Seus direitos",
    body: (
      <>
        <p>
          Pela LGPD (art. 18), você pode pedir: confirmação de que tratamos seus
          dados; acesso; correção; anonimização, bloqueio ou eliminação de dados
          desnecessários; portabilidade; eliminação de dados tratados com
          consentimento; informação sobre compartilhamento; revogação do
          consentimento; e oposição a tratamentos.
        </p>
        <ul>
          <li>
            <strong>Vendedoras:</strong> boa parte dos dados pode ser vista e
            alterada no próprio painel. Para os demais pedidos, escreva para{" "}
            {OP.privacyEmail}.
          </li>
          <li>
            <strong>Clientes:</strong> como a controladora dos seus dados é a
            Vendedora, fale primeiro com a loja onde fez o pedido (o WhatsApp
            dela aparece na loja). Se preferir, escreva para {OP.privacyEmail}:
            encaminharemos o pedido à Vendedora e daremos o apoio técnico
            necessário.
          </li>
        </ul>
        <p>
          Respondemos em até 15 dias. Você também pode apresentar reclamação à
          ANPD (www.gov.br/anpd).
        </p>
      </>
    ),
  },
  {
    id: "cookies",
    title: "Cookies e armazenamento no navegador",
    body: (
      <p>
        Usamos apenas cookies e armazenamento local essenciais: manter a
        Vendedora conectada, proteger formulários e salvar o rascunho do pedido
        da Cliente. Não usamos cookies de publicidade nem rastreamento de
        terceiros. Se isso mudar, esta Política será atualizada antes.
      </p>
    ),
  },
  {
    id: "encarregado",
    title: "Contato sobre privacidade",
    body: (
      <p>
        Como agente de tratamento de pequeno porte, a {B} não indica um
        encarregado (Resolução CD/ANPD nº 2/2022, art. 11). Para exercer seus
        direitos, pedir para sair da lista de contatos ou tirar dúvidas sobre
        dados pessoais, escreva para {OP.privacyEmail}. Dúvidas gerais:{" "}
        {OP.email}.
      </p>
    ),
  },
  {
    id: "alteracoes",
    title: "Alterações desta Política",
    body: (
      <p>
        Podemos atualizar esta Política para refletir mudanças no serviço ou na
        lei. Mudanças relevantes serão avisadas às Vendedoras por e-mail ou no
        painel. A data da última atualização fica no topo da página. Veja também
        os{" "}
        <Link href="/termos" className="underline underline-offset-4">
          Termos de Uso
        </Link>
        .
      </p>
    ),
  },
];

export default function PrivacyPage() {
  return (
    <LegalDocument
      title="Política de Privacidade"
      intro={
        <p>
          Como tratamos os dados de quem vende com a {B} e de quem compra nas
          lojas. Em resumo: usamos o mínimo necessário, não vendemos dados,
          apagamos imagens e PDFs assim que o pedido termina e cada loja só vê
          os próprios dados.
        </p>
      }
      sections={sections}
      related={{ href: "/termos", label: "Termos de Uso" }}
    />
  );
}
