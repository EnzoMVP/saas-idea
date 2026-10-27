import { describe, expect, it } from "vitest";
import {
  buildOrdersCsv,
  CSV_BOM,
  CSV_HEADER,
  csvCell,
  csvDateTime,
  csvMoney,
  csvWhatsapp,
  describeItem,
  type ExportOrder,
  ordersCsvFileName,
} from "./export-csv";

const order: ExportOrder = {
  number: 12,
  status: "delivered",
  customerName: "Maria José",
  customerWhatsapp: "5511999998888",
  totalCents: 12590,
  creditsRequired: 2,
  submittedAt: new Date("2026-10-27T17:30:00Z"),
  approvedAt: new Date("2026-10-28T12:05:00Z"),
  deliveredAt: null,
  items: [
    {
      productName: "Agenda 2027",
      sizeLabel: "A5",
      quantity: 2,
      options: [{ groupName: "Arame", optionName: "Dourado" }],
      texts: ["Maria", " ", "2027"],
    },
    {
      productName: "Caderno",
      sizeLabel: "Universitário",
      quantity: 1,
      options: [],
      texts: [],
    },
  ],
};

describe("células do CSV", () => {
  it("põe aspas quando há separador, aspas, quebra de linha ou espaço nas pontas", () => {
    expect(csvCell("simples")).toBe("simples");
    expect(csvCell("a;b")).toBe('"a;b"');
    expect(csvCell('diz "oi"')).toBe('"diz ""oi"""');
    expect(csvCell("linha\nnova")).toBe('"linha\nnova"');
    expect(csvCell(" borda")).toBe('" borda"');
    expect(csvCell("")).toBe("");
  });

  it("neutraliza fórmulas digitadas pela cliente", () => {
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell("+5511")).toBe("'+5511");
    expect(csvCell("-1")).toBe("'-1");
    expect(csvCell("@soma")).toBe("'@soma");
    expect(csvCell("=a;b")).toBe('"\'=a;b"');
    expect(csvCell("Ana-Clara")).toBe("Ana-Clara");
  });

  it("dinheiro com vírgula decimal, sem R$ e sem ponto de milhar", () => {
    expect(csvMoney(0)).toBe("0,00");
    expect(csvMoney(5)).toBe("0,05");
    expect(csvMoney(12590)).toBe("125,90");
    expect(csvMoney(123456789)).toBe("1234567,89");
    expect(csvMoney(-250)).toBe("-2,50");
  });

  it("data e hora de Brasília em dd/mm/aaaa hh:mm", () => {
    expect(csvDateTime(new Date("2026-10-27T17:30:00Z"))).toBe(
      "27/10/2026 14:30",
    );
    expect(csvDateTime(new Date("2026-01-01T02:59:00Z"))).toBe(
      "31/12/2025 23:59",
    );
    expect(csvDateTime(new Date("2026-03-05T03:00:00Z"))).toBe(
      "05/03/2026 00:00",
    );
    expect(csvDateTime(null)).toBe("");
  });

  it("WhatsApp sempre como texto legível", () => {
    expect(csvWhatsapp("5511999998888")).toBe("(11) 99999-8888");
    expect(csvWhatsapp("551133334444")).toBe("(11) 3333-4444");
    expect(csvWhatsapp("351912345678")).toBe("35 1912345678");
    expect(csvWhatsapp(null)).toBe("");
  });

  it("descreve o item com quantidade, opções e textos não vazios", () => {
    expect(describeItem(order.items[0] as ExportOrder["items"][number])).toBe(
      "2× Agenda 2027 A5 (Arame: Dourado; Textos: “Maria”, “2027”)",
    );
    expect(describeItem(order.items[1] as ExportOrder["items"][number])).toBe(
      "1× Caderno Universitário",
    );
  });
});

describe("planilha de pedidos", () => {
  it("começa com BOM, usa ; e CRLF, uma linha por pedido", () => {
    const csv = buildOrdersCsv([order]);
    expect(csv.startsWith(CSV_BOM)).toBe(true);
    const lines = csv.slice(1).split("\r\n");
    expect(lines).toHaveLength(3);
    expect(lines[2]).toBe("");
    expect(lines[0]).toBe(CSV_HEADER.join(";"));
    expect(lines[1]).toBe(
      [
        "12",
        "27/10/2026 14:30",
        "Entregue",
        "Maria José",
        "(11) 99999-8888",
        "2× Agenda 2027 A5 (Arame: Dourado; Textos: “Maria”, “2027”) | 1× Caderno Universitário",
        "3",
        "125,90",
        "2",
        "28/10/2026 09:05",
        "",
      ]
        .map(csvCell)
        .join(";"),
    );
    expect(lines[1]).toContain('"2× Agenda');
  });

  it("pedido com dados da cliente apagados sai com as colunas vazias", () => {
    const csv = buildOrdersCsv([
      { ...order, customerName: null, customerWhatsapp: null },
    ]);
    const row = csv.slice(1).split("\r\n")[1]?.split(";") ?? [];
    expect(row[3]).toBe("");
    expect(row[4]).toBe("");
  });

  it("sem pedidos: só o cabeçalho", () => {
    expect(buildOrdersCsv([])).toBe(`${CSV_BOM}${CSV_HEADER.join(";")}\r\n`);
  });

  it("nome do arquivo usa o dia de Brasília", () => {
    expect(
      ordersCsvFileName("ana-papelaria", new Date("2026-10-28T02:00:00Z")),
    ).toBe("pedidos-ana-papelaria-2026-10-27.csv");
  });
});
